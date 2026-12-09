import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectFormat } from '@hl7-viewer/core';
import {
  AVAILABLE_VERSIONS,
  preloadAllDefinitions,
  type VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import { LANGUAGES, setLanguage, type Language } from './i18n';
import { NetworkIndicator } from './components/NetworkIndicator';
import { Preview } from './components/Preview';
import { summarize } from './preview';
import { EXAMPLE_MESSAGE } from './example';

export function App() {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState('');
  const [defs, setDefs] = useState<Map<string, VersionDefinitions> | null>(null);

  // All definitions are loaded up front, so that working with a message never needs the network.
  useEffect(() => {
    let cancelled = false;
    void preloadAllDefinitions().then((all) => {
      if (!cancelled) setDefs(new Map(all.map((d) => [d.version, d])));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const format = useMemo(() => detectFormat(input), [input]);
  const summary = useMemo(() => (format === 'hl7v2' ? summarize(input) : null), [format, input]);

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-bold">{t('app.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('app.tagline')}</p>
          </div>
          <div className="flex items-center gap-3">
            <NetworkIndicator ready={defs !== null} />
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

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-2">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="hl7-input" className="font-semibold">
              {t('input.label')}
            </label>
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => setInput(EXAMPLE_MESSAGE)}
                className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t('input.example')}
              </button>
              <button
                type="button"
                onClick={() => setInput('')}
                className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t('input.clear')}
              </button>
            </div>
          </div>
          {/* spellcheck/autocomplete off: browser "enhanced spellcheck" sends text to the cloud. */}
          <textarea
            id="hl7-input"
            data-testid="hl7-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('input.placeholder')}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            data-gramm="false"
            data-enable-grammarly="false"
            className="h-96 w-full resize-y rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-sm whitespace-pre dark:border-slate-700 dark:bg-slate-900"
          />
          <p className="text-sm text-slate-600 dark:text-slate-400" data-testid="status">
            {defs
              ? t('status.ready', { versions: AVAILABLE_VERSIONS.join(', ') })
              : t('status.loading')}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('privacy.explanation')}</p>
        </section>

        <section className="space-y-4">
          <p className="text-sm">
            <span className="font-medium">{t('status.format')}: </span>
            <span data-testid="format">
              {input.trim() ? t(`status.formats.${format}`) : t('status.empty')}
            </span>
          </p>
          {summary && <Preview summary={summary} defs={defs?.get(summary.version)} />}
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-6xl space-y-1 px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
          <p>{t('footer.disclaimer')}</p>
          <p>{t('footer.sources')}</p>
          <p>{t('footer.trademark')}</p>
        </div>
      </footer>
    </div>
  );
}
