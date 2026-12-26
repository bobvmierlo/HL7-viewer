import { useTranslation } from 'react-i18next';
import type { Diagnostic } from '@hl7-viewer/core';
import { ediValue, type EdiParseResult, type EdiValidation } from '@hl7-viewer/edifact';
import { severityByPath } from '../diagnostics';
import { findNode, searchNodes, type TreeNode } from '../model';
import type { EdiView } from '../ediModel';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { EdiDetailPane } from './EdiDetailPane';
import { Side } from './SideColumn';
import { SearchResults } from './SearchResults';
import { Tree } from './Tree';

interface Props {
  parsed: EdiParseResult;
  validation: EdiValidation;
  views: EdiView[];
  onJump: (d: Diagnostic) => void;
  onEdit: (node: TreeNode, value: string) => void;
  messageIndex: number;
  onMessageIndex: (i: number) => void;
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

function Item({
  label,
  value,
  testId,
}: {
  label: string;
  value: string | undefined;
  testId?: string;
}) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="truncate font-medium" data-testid={testId} title={value}>
        {value}
      </dd>
    </div>
  );
}

/** `261210:1015` (YYMMDD:HHMM) or `20261210:1015` as a readable date. */
function ediDateTime(date: string, time: string): string {
  const d = date.length === 6 ? `20${date}` : date;
  if (!/^\d{8}$/.test(d)) return [date, time].filter(Boolean).join(' ');
  const t = /^\d{4}$/.test(time) ? ` ${time.slice(0, 2)}:${time.slice(2)}` : '';
  return `${d.slice(6, 8)}-${d.slice(4, 6)}-${d.slice(0, 4)}${t}`;
}

export function EdiInspector(p: Props) {
  const { t, i18n } = useTranslation();
  const view = p.views[p.messageIndex];
  const release = p.parsed.delimiters.release;
  const inputDiagnostics = [
    ...p.parsed.diagnostics,
    ...p.validation.diagnostics.filter((d) => d.messageIndex === undefined),
  ];
  const messageDiagnostics = p.validation.diagnostics.filter(
    (d) => d.messageIndex === p.messageIndex,
  );
  const severities = severityByPath([
    ...inputDiagnostics.filter((d) => d.path),
    ...messageDiagnostics,
  ]);
  const selectedNode = view && p.selected ? findNode(view.segments, p.selected) : undefined;
  const nodeDiagnostics = selectedNode
    ? [...inputDiagnostics, ...messageDiagnostics].filter((d) => d.path === selectedNode.path)
    : [];
  const results = view && p.query.trim() ? searchNodes(view.segments, p.query) : null;
  const errorCount = (i: number) =>
    p.validation.diagnostics.filter((d) => d.messageIndex === i && d.severity === 'error').length;

  if (!view) {
    return inputDiagnostics.length ? (
      <Side slot="findings">
        <DiagnosticsPanel
          input={inputDiagnostics}
          message={[]}
          version={undefined}
          structure={undefined}
          onJump={p.onJump}
        />
      </Side>
    ) : null;
  }

  const a = view.analysis;
  const def = a.def;
  const unb = view.interchange?.header;
  const v = (e: number, c = 1) => (unb ? ediValue(unb, e, c, release) : '');
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  const id = [a.type, a.version, a.release, a.agency, a.assoc].filter(Boolean).join(':');

  return (
    <div className="space-y-4">
      {p.parsed.messages.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="message-tabs">
          <span className="text-slate-600">
            {t('summary.messages', { count: p.parsed.messages.length })}:
          </span>
          {p.parsed.messages.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => p.onMessageIndex(i)}
              className={`rounded border px-2 py-0.5 ${
                i === p.messageIndex
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t('summary.message', { n: i + 1 })}
              {errorCount(i) > 0 && (
                <span className="ml-1.5 rounded-full bg-red-600 px-1.5 text-xs text-white">
                  {errorCount(i)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <section
        className="rounded-md border border-slate-200 p-3 text-sm dark:border-slate-700"
        data-testid="summary"
      >
        <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
          <h2 className="text-base font-semibold" data-testid="summary-type">
            {def ? `${def.title[lang]} (${def.type} ${def.version})` : id}
          </h2>
          {def && <span className="font-mono text-xs text-slate-500">{id}</span>}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <Item label={t('edi.summary.reference')} value={a.reference} />
          <Item label={t('edi.summary.sender')} value={v(2)} />
          <Item label={t('edi.summary.recipient')} value={v(3)} />
          <Item
            label={t('edi.summary.prepared')}
            value={unb ? ediDateTime(v(4, 1), v(4, 2)) : undefined}
          />
          <Item label={t('edi.summary.interchange')} value={v(5)} />
          <Item
            label={t('edi.summary.syntax')}
            value={p.parsed.syntax ? `${p.parsed.syntax} v${p.parsed.syntaxVersion}` : undefined}
          />
        </dl>
        <p className="mt-2 text-xs text-slate-500" data-testid="summary-source">
          {def ? t('edi.summary.source', { source: def.source }) : t('edi.summary.noDefinition')}
        </p>
      </section>

      <Side slot="findings">
        <DiagnosticsPanel
          input={inputDiagnostics}
          message={messageDiagnostics}
          version={undefined}
          structure={undefined}
          onJump={p.onJump}
          noneText={
            def ? t('edi.none', { message: `${def.type} ${def.version}` }) : t('edi.noneEnvelope')
          }
        />
      </Side>

      <div className="space-y-4">
        <section className="min-w-0 rounded-md border border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
            <span className="font-semibold">{t('tree.title')}</span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={p.showEmpty}
                  onChange={(e) => p.onShowEmpty(e.target.checked)}
                />
                {t('tree.showEmpty')}
              </label>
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
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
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
                nodes={view.segments}
                expanded={p.expanded}
                selected={p.selected}
                revealSelected={p.revealSelected}
                severities={severities}
                showEmpty={p.showEmpty}
                onToggle={p.onToggle}
                onSelect={p.onSelect}
              />
            )}
          </div>
        </section>
        <Side slot="details">
          <aside className="min-h-0 min-w-0 overflow-auto rounded-md border border-slate-200 p-3 dark:border-slate-700">
            <h2 className="mb-2 font-semibold">{t('detail.title')}</h2>
            <EdiDetailPane
              node={selectedNode}
              diagnostics={nodeDiagnostics}
              known={!!def}
              onEdit={p.onEdit}
            />
          </aside>
        </Side>
      </div>
    </div>
  );
}
