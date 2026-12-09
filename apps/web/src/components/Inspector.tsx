import { useTranslation } from 'react-i18next';
import type { Tables } from '@hl7-viewer/hl7v2-defs';
import type { ParseResult } from '@hl7-viewer/hl7v2-parser';
import { findNode, searchNodes, type MessageView, type TreeNode } from '../model';
import { Summary } from './Summary';
import { Tree } from './Tree';
import { GridView } from './GridView';
import { SearchResults } from './SearchResults';
import { DetailPane } from './DetailPane';

export type ViewMode = 'tree' | 'grid';

/** Above this many messages a dropdown replaces the buttons. */
const MAX_TABS = 20;

interface Props {
  result: ParseResult;
  view: MessageView | undefined;
  tables: Tables;
  messageIndex: number;
  onMessageIndex: (i: number) => void;
  selected: string | undefined;
  /** Scroll the selected row into view (selection came from the editor). */
  revealSelected: boolean;
  onSelect: (node: TreeNode) => void;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  showEmpty: boolean;
  onShowEmpty: (v: boolean) => void;
  mode: ViewMode;
  onMode: (m: ViewMode) => void;
  query: string;
  onQuery: (q: string) => void;
}

const tabClass = (active: boolean) =>
  `rounded px-2 py-0.5 ${active ? 'bg-teal-700 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`;

export function Inspector(p: Props) {
  const { t } = useTranslation();
  const { result, view } = p;
  const selectedNode = view && p.selected ? findNode(view.segments, p.selected) : undefined;
  const results = view && p.query.trim() ? searchNodes(view.segments, p.query) : null;

  return (
    <div className="space-y-4">
      {result.messages.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="message-tabs">
          <span className="text-slate-600">
            {t('summary.messages', { count: result.messages.length })}:
          </span>
          {result.messages.length <= MAX_TABS ? (
            result.messages.map((_, i) => (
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
              </button>
            ))
          ) : (
            <>
              <button
                type="button"
                className="rounded border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700"
                disabled={p.messageIndex === 0}
                onClick={() => p.onMessageIndex(p.messageIndex - 1)}
                aria-label={t('summary.previous')}
              >
                ‹
              </button>
              <select
                value={p.messageIndex}
                onChange={(e) => p.onMessageIndex(Number(e.target.value))}
                className="rounded border border-slate-300 bg-transparent px-2 py-0.5 dark:border-slate-700"
                aria-label={t('summary.messages', { count: result.messages.length })}
              >
                {result.messages.map((_, i) => (
                  <option key={i} value={i}>
                    {t('summary.message', { n: i + 1 })} / {result.messages.length}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="rounded border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700"
                disabled={p.messageIndex === result.messages.length - 1}
                onClick={() => p.onMessageIndex(p.messageIndex + 1)}
                aria-label={t('summary.next')}
              >
                ›
              </button>
            </>
          )}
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
                <div className="flex items-center gap-1" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={p.mode === 'tree'}
                    className={tabClass(p.mode === 'tree')}
                    onClick={() => p.onMode('tree')}
                  >
                    {t('tree.title')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={p.mode === 'grid'}
                    className={tabClass(p.mode === 'grid')}
                    onClick={() => p.onMode('grid')}
                  >
                    {t('grid.title')}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={p.showEmpty}
                      onChange={(e) => p.onShowEmpty(e.target.checked)}
                    />
                    {t('tree.showEmpty')}
                  </label>
                  {p.mode === 'tree' && !results && (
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
                  <SearchResults results={results} selected={p.selected} onSelect={p.onSelect} />
                ) : p.mode === 'tree' ? (
                  <Tree
                    nodes={view.segments}
                    expanded={p.expanded}
                    selected={p.selected}
                    revealSelected={p.revealSelected}
                    showEmpty={p.showEmpty}
                    onToggle={p.onToggle}
                    onSelect={p.onSelect}
                  />
                ) : (
                  <GridView
                    segments={view.segments}
                    selected={p.selected}
                    showEmpty={p.showEmpty}
                    onSelect={p.onSelect}
                  />
                )}
              </div>
            </section>
            <aside className="min-w-0 rounded-md border border-slate-200 p-3 lg:sticky lg:top-4 lg:max-h-[80vh] lg:self-start lg:overflow-auto dark:border-slate-700">
              <h2 className="mb-2 font-semibold">{t('detail.title')}</h2>
              <DetailPane node={selectedNode} defs={view.defs} tables={p.tables} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
