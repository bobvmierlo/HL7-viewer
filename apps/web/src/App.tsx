import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectFormat } from '@hl7-viewer/core';
import { AVAILABLE_VERSIONS, preloadAll, type Reference } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { LANGUAGES, setLanguage, type Language } from './i18n';
import { NetworkIndicator } from './components/NetworkIndicator';
import { Inspector } from './components/Inspector';
import { EXAMPLE_MESSAGE } from './example';

const buttonClass =
  'rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

export function App() {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState('');
  const [reference, setReference] = useState<Reference | null>(null);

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
            <label htmlFor="hl7-input" className="font-semibold">
              {t('input.label')}
            </label>
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => setInput(EXAMPLE_MESSAGE)}
                className={buttonClass}
              >
                {t('input.example')}
              </button>
              <button type="button" onClick={() => setInput('')} className={buttonClass}>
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
            className="h-48 w-full resize-y rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-sm whitespace-pre dark:border-slate-700 dark:bg-slate-900"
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

        {result && reference && <Inspector key={input} result={result} reference={reference} />}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl space-y-1 px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
          <p>{t('footer.disclaimer')}</p>
          <p>{t('footer.sources')}</p>
          <p>{t('footer.trademark')}</p>
        </div>
      </footer>
    </div>
  );
}
