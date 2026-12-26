import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Diagnostic } from '@hl7-viewer/core';
import { searchDoc, severityInTree, type DocView } from '../docModel';
import type { DocRef } from '../docReference';
import { findNode, type TreeNode } from '../model';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { DocChecks } from './DocChecks';
import { DocDetailPane } from './DocDetailPane';
import { Narrative } from './Narrative';
import { Side } from './SideColumn';
import { SearchResults } from './SearchResults';
import { Tree } from './Tree';

interface Props {
  doc: DocView;
  onJump: (d: Diagnostic) => void;
  onGoTo: (path: string) => void;
  onReference: (ref: DocRef) => void;
  onEdit: (node: TreeNode, value: string) => void;
  selected: string | undefined;
  revealSelected: boolean;
  onSelect: (node: TreeNode) => void;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  showEmpty: boolean;
  onShowEmpty: (v: boolean) => void;
  query: string;
  onQuery: (q: string) => void;
}

const box = 'rounded-md border border-slate-200 text-sm dark:border-slate-700';

/** Inspector for FHIR, CDA/HL7 v3 and DICOM. */
export function DocInspector(p: Props) {
  const { t } = useTranslation();
  const { doc } = p;
  const severities = useMemo(() => severityInTree(doc.nodes, doc.diagnostics), [doc]);
  const results = useMemo(
    () => (p.query.trim() ? searchDoc(doc.nodes, p.query) : null),
    [doc, p.query],
  );
  const selectedNode = p.selected ? findNode(doc.nodes, p.selected) : undefined;
  const nodeDiagnostics = selectedNode
    ? doc.diagnostics.filter((d) => d.path === selectedNode.path)
    : [];

  return (
    <div className="space-y-4">
      {doc.nodes.length > 0 && (
        <section className={`${box} p-3`} data-testid="summary">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-base font-semibold" data-testid="summary-type">
              {doc.title}
            </h2>
            {doc.subtitle && <span data-testid="summary-subtitle">{doc.subtitle}</span>}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            {doc.items.map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="text-xs text-slate-500">{t(`doc.item.${key}`)}</dt>
                <dd className="truncate font-medium" title={value} data-testid={`item-${key}`}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {doc.kind !== 'fhir' && (
            <p className="mt-2 text-xs text-slate-500">{t(`doc.note.${doc.kind}`)}</p>
          )}
        </section>
      )}

      <Side slot="findings">
        <DiagnosticsPanel
          input={doc.diagnostics}
          message={[]}
          version={undefined}
          structure={undefined}
          onJump={p.onJump}
          noneText={t(`doc.none.${doc.none}`)}
        />
      </Side>

      {doc.checks && <DocChecks {...doc.checks} />}

      {doc.entries.length > 0 && (
        <details open={doc.entries.length <= 12} className={box}>
          <summary className="cursor-pointer px-3 py-2 font-semibold">
            {t('doc.entries')} ({doc.entries.length})
          </summary>
          <ul className="max-h-64 overflow-auto px-2 pb-2" data-testid="entries">
            {doc.entries.map((e) => (
              <li key={e.path}>
                <button
                  type="button"
                  onClick={() => p.onGoTo(e.path)}
                  className="flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="w-40 shrink-0 truncate font-medium text-teal-800 dark:text-teal-300">
                    {e.type}
                  </span>
                  <span className="min-w-0 truncate">{e.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {doc.readable.length > 0 && (
        <details open={doc.kind === 'hl7v3'} className={box}>
          <summary className="cursor-pointer px-3 py-2 font-semibold">
            {t('doc.readable')} ({doc.readable.length})
          </summary>
          <div className="max-h-[70vh] space-y-3 overflow-auto px-3 pb-3" data-testid="readable">
            {doc.readable.map((r) => (
              <article key={r.path} className="space-y-1">
                <h3 className="font-semibold">
                  <button
                    type="button"
                    className="text-left hover:underline"
                    onClick={() => p.onGoTo(r.path)}
                  >
                    {r.title || r.path}
                  </button>
                </h3>
                <Narrative el={r.content} />
              </article>
            ))}
          </div>
        </details>
      )}

      {doc.nodes.length > 0 && (
        <div className="space-y-4">
          <section className="min-w-0 rounded-md border border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
              <span className="font-semibold">{t('tree.title')}</span>
              <div className="flex flex-wrap items-center gap-3">
                {doc.kind === 'dicom' && (
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={p.showEmpty}
                      onChange={(e) => p.onShowEmpty(e.target.checked)}
                    />
                    {t('tree.showEmpty')}
                  </label>
                )}
                {!results && (
                  <>
                    <button type="button" className="underline" onClick={p.onExpandAll}>
                      {t('tree.expandAll')}
                    </button>
                    <button type="button" className="underline" onClick={p.onCollapseAll}>
                      {t('tree.collapseAll')}
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
              <input
                type="search"
                value={p.query}
                onChange={(e) => p.onQuery(e.target.value)}
                placeholder={t(`doc.search.${doc.kind}`)}
                aria-label={t(`doc.search.${doc.kind}`)}
                spellCheck={false}
                autoComplete="off"
                data-testid="search"
                className="w-full rounded border border-slate-300 bg-transparent px-2 py-0.5 dark:border-slate-700"
              />
            </div>
            <div className="max-h-[70vh] overflow-auto p-2">
              {results ? (
                <SearchResults
                  results={results}
                  severities={severities}
                  selected={p.selected}
                  onSelect={p.onSelect}
                />
              ) : (
                <Tree
                  nodes={doc.nodes}
                  expanded={p.expanded}
                  selected={p.selected}
                  revealSelected={p.revealSelected}
                  severities={severities}
                  showEmpty={p.showEmpty || doc.kind !== 'dicom'}
                  onToggle={p.onToggle}
                  onSelect={p.onSelect}
                />
              )}
            </div>
          </section>
          <Side slot="details">
            <aside className="min-h-0 min-w-0 overflow-auto rounded-md border border-slate-200 p-3 dark:border-slate-700">
              <h2 className="mb-2 font-semibold">{t('detail.title')}</h2>
              <DocDetailPane
                node={selectedNode}
                diagnostics={nodeDiagnostics}
                onEdit={p.onEdit}
                onGoTo={p.onGoTo}
                onReference={p.onReference}
              />
            </aside>
          </Side>
        </div>
      )}
    </div>
  );
}
