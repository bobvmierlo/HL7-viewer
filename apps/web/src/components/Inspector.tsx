import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Reference } from '@hl7-viewer/hl7v2-defs';
import type { ParseResult } from '@hl7-viewer/hl7v2-parser';
import { buildMessageView, findNode, type TreeNode } from '../model';
import { Summary } from './Summary';
import { Tree } from './Tree';
import { DetailPane } from './DetailPane';

interface Props {
  result: ParseResult;
  reference: Reference;
}

function collectPaths(nodes: TreeNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.children.length) {
      out.push(n.path);
      collectPaths(n.children, out);
    }
  }
  return out;
}

export function Inspector({ result, reference }: Props) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const message = result.messages[Math.min(index, result.messages.length - 1)];
  const view = useMemo(
    () => (message ? buildMessageView(message, reference) : undefined),
    [message, reference],
  );
  // Segments start expanded so all fields are visible; deeper levels open on demand.
  const [expanded, setExpanded] = useState<Set<string> | null>(null);
  const [selected, setSelected] = useState<string | undefined>();
  const [showEmpty, setShowEmpty] = useState(false);

  const effectiveExpanded = useMemo(
    () => expanded ?? new Set(view?.segments.map((s) => s.path) ?? []),
    [expanded, view],
  );
  const selectedNode = view && selected ? findNode(view.segments, selected) : undefined;

  const toggle = (path: string) => {
    const next = new Set(effectiveExpanded);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setExpanded(next);
  };

  return (
    <div className="space-y-4">
      {result.messages.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="message-tabs">
          <span className="text-slate-600">
            {t('summary.messages', { count: result.messages.length })}:
          </span>
          {result.messages.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setIndex(i);
                setSelected(undefined);
                setExpanded(null);
              }}
              className={`rounded border px-2 py-0.5 ${
                i === index
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t('summary.message', { n: i + 1 })}
            </button>
          ))}
        </div>
      )}

      {result.diagnostics.length > 0 && (
        <section className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950">
          <h2 className="font-semibold">{t('diagnostics.title')}</h2>
          <ul className="list-disc pl-5" data-testid="diagnostics">
            {result.diagnostics.map((d, i) => (
              <li key={i}>
                {t(`diagnostics.${d.message}`, { defaultValue: d.message })}
                {d.path && <span className="ml-1 font-mono">({d.path})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view && (
        <>
          <Summary view={view} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section className="min-w-0 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                <h2 className="font-semibold">{t('tree.title')}</h2>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={showEmpty}
                      onChange={(e) => setShowEmpty(e.target.checked)}
                    />
                    {t('tree.showEmpty')}
                  </label>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => setExpanded(new Set(collectPaths(view.segments)))}
                  >
                    {t('tree.expandAll')}
                  </button>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => setExpanded(new Set())}
                  >
                    {t('tree.collapseAll')}
                  </button>
                </div>
              </div>
              <div className="max-h-[70vh] overflow-auto p-2">
                <Tree
                  nodes={view.segments}
                  expanded={effectiveExpanded}
                  selected={selected}
                  showEmpty={showEmpty}
                  onToggle={toggle}
                  onSelect={(n) => setSelected(n.path)}
                />
              </div>
            </section>
            <aside className="min-w-0 rounded-md border border-slate-200 p-3 lg:sticky lg:top-4 lg:max-h-[80vh] lg:self-start lg:overflow-auto dark:border-slate-700">
              <h2 className="mb-2 font-semibold">{t('detail.title')}</h2>
              <DetailPane node={selectedNode} defs={view.defs} tables={reference.tables} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
