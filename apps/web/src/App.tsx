import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectFormat } from '@hl7-viewer/core';
import { AVAILABLE_VERSIONS, preloadAll, type Reference } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2, type Message } from '@hl7-viewer/hl7v2-parser';
import { LANGUAGES, setLanguage, type Language } from './i18n';
import { NetworkIndicator } from './components/NetworkIndicator';
import { Inspector, type ViewMode } from './components/Inspector';
import { Hl7Editor, type HoverInfo } from './components/Hl7Editor';
import {
  ancestorsOf,
  buildMessageView,
  findNode,
  flatten,
  nodeAt,
  type MessageView,
  type TreeNode,
} from './model';
import { EXAMPLE_MESSAGE } from './example';

// Views per message, built on demand (hover and cursor can point into any message).
const viewCache = new WeakMap<Message, { reference: Reference; view: MessageView }>();
function cachedView(message: Message, reference: Reference): MessageView {
  const hit = viewCache.get(message);
  if (hit && hit.reference === reference) return hit.view;
  const view = buildMessageView(message, reference);
  viewCache.set(message, { reference, view });
  return view;
}

const buttonClass =
  'rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

interface Selection {
  path: string;
  /** Where the selection was made; decides which side scrolls to it. */
  source: 'editor' | 'inspector';
}

export function App() {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState('');
  const [reference, setReference] = useState<Reference | null>(null);
  const [messageIndex, setMessageIndex] = useState(0);
  const [selection, setSelection] = useState<Selection | undefined>();
  const [expanded, setExpanded] = useState<Set<string> | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [mode, setMode] = useState<ViewMode>('tree');
  const [query, setQuery] = useState('');

  // All definitions are loaded up front, so that working with a message never needs the network.
  useEffect(() => {
    let cancelled = false;
    void preloadAll().then((ref) => {
      if (!cancelled) setReference(ref);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const format = useMemo(() => detectFormat(input), [input]);
  const result = useMemo(() => (format === 'hl7v2' ? parseHl7v2(input) : null), [format, input]);

  const viewOf = useCallback(
    (i: number): MessageView | undefined => {
      const message = result?.messages[i];
      return message && reference ? cachedView(message, reference) : undefined;
    },
    [result, reference],
  );

  const index = result ? Math.min(messageIndex, Math.max(0, result.messages.length - 1)) : 0;
  const view = viewOf(index);
  const expandedSet = expanded ?? new Set(view?.segments.map((s) => s.path) ?? []);
  const selectedNode = view && selection ? findNode(view.segments, selection.path) : undefined;

  const messageAt = useCallback(
    (pos: number) => result?.messages.findIndex((m) => pos >= m.start && pos <= m.end) ?? -1,
    [result],
  );

  const changeInput = (value: string) => {
    setInput(value);
    setSelection(undefined);
    setExpanded(null);
    setMessageIndex(0);
  };

  const onCursor = (pos: number) => {
    const i = messageAt(pos);
    const v = i >= 0 ? viewOf(i) : undefined;
    const node = v ? nodeAt(v.segments, pos) : undefined;
    if (!v || !node) return;
    if (i !== index) setMessageIndex(i);
    const base = i !== index ? new Set(v.segments.map((s) => s.path)) : expandedSet;
    setExpanded(new Set([...base, ...ancestorsOf(v.segments, node.path)]));
    setSelection({ path: node.path, source: 'editor' });
  };

  const hoverAt = (pos: number): HoverInfo | undefined => {
    const i = messageAt(pos);
    const v = i >= 0 ? viewOf(i) : undefined;
    const node = v ? nodeAt(v.segments, pos) : undefined;
    if (!node) return undefined;
    return {
      path: node.path,
      name: node.name,
      value: node.value,
      ...(node.meaning ? { meaning: node.meaning } : {}),
    };
  };

  const onSelect = (node: TreeNode) => setSelection({ path: node.path, source: 'inspector' });

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-bold">{t('app.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('app.tagline')}</p>
          </div>
          <div className="flex items-center gap-3">
            <NetworkIndicator ready={reference !== null} />
            <label className="text-sm">
              <span className="sr-only">{t('footer.language')}</span>
              <select
                value={i18n.language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="rounded border border-slate-300 bg-transparent px-2 py-1 dark:border-slate-700"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t('input.label')}</h2>
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => changeInput(EXAMPLE_MESSAGE)}
                className={buttonClass}
              >
                {t('input.example')}
              </button>
              <button type="button" onClick={() => changeInput('')} className={buttonClass}>
                {t('input.clear')}
              </button>
            </div>
          </div>
          <Hl7Editor
            value={input}
            onChange={changeInput}
            result={result}
            highlight={
              selectedNode
                ? {
                    start: selectedNode.start,
                    end: selectedNode.end,
                    scroll: selection?.source === 'inspector',
                  }
                : undefined
            }
            onCursor={onCursor}
            hoverAt={hoverAt}
            placeholder={t('input.placeholder')}
            label={t('input.label')}
          />
          <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600 dark:text-slate-400">
            <p data-testid="status">
              {reference
                ? t('status.ready', {
                    first: AVAILABLE_VERSIONS[0],
                    last: AVAILABLE_VERSIONS[AVAILABLE_VERSIONS.length - 1],
                  })
                : t('status.loading')}
            </p>
            <p>
              <span className="font-medium">{t('status.format')}: </span>
              <span data-testid="format">
                {input.trim() ? t(`status.formats.${format}`) : t('status.empty')}
              </span>
            </p>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('privacy.explanation')}</p>
        </section>

        {result && reference && (
          <Inspector
            result={result}
            view={view}
            tables={reference.tables}
            messageIndex={index}
            onMessageIndex={(i) => {
              setMessageIndex(i);
              setSelection(undefined);
              setExpanded(null);
            }}
            selected={selection?.path}
            revealSelected={selection?.source === 'editor'}
            onSelect={onSelect}
            expanded={expandedSet}
            onToggle={(path) => {
              const next = new Set(expandedSet);
              if (next.has(path)) next.delete(path);
              else next.add(path);
              setExpanded(next);
            }}
            onExpandAll={() =>
              setExpanded(
                new Set(
                  flatten(view?.segments ?? [])
                    .filter((n) => n.children.length)
                    .map((n) => n.path),
                ),
              )
            }
            onCollapseAll={() => setExpanded(new Set())}
            showEmpty={showEmpty}
            onShowEmpty={setShowEmpty}
            mode={mode}
            onMode={setMode}
            query={query}
            onQuery={setQuery}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl space-y-1 px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
          <p>{t('footer.disclaimer')}</p>
          <p>{t('footer.sources')}</p>
          <p>{t('footer.trademark')}</p>
          <p data-testid="app-version">
            HL7 Viewer v{__APP_VERSION__} ·{' '}
            <a
              className="underline"
              href="https://github.com/bobvmierlo/HL7-viewer"
              rel="noopener noreferrer"
              target="_blank"
            >
              {t('footer.source')}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
