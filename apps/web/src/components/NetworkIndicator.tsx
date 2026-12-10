import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { classifyRequest, type SeenRequest } from '../network';

/**
 * Counts requests that left the browser after the app became ready, using the Resource Timing API,
 * and shows which they were. Gives users a visible, verifiable signal that pasting a message causes
 * no traffic, and an explanation when something else (an extension or security software) sends one.
 * Local loads (cache, service worker, extensions, the tool's own files) do not count; see network.ts.
 */
export function NetworkIndicator({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const [seen, setSeen] = useState<SeenRequest[]>([]);

  useEffect(() => {
    if (!ready) return;
    const observer = new PerformanceObserver((list) => {
      const found = list
        .getEntries()
        .map((e) => classifyRequest(e as PerformanceResourceTiming, window.location.origin))
        .filter((r): r is SeenRequest => r !== undefined);
      if (found.length) setSeen((s) => [...s, ...found]);
    });
    observer.observe({ type: 'resource', buffered: false });
    return () => observer.disconnect();
  }, [ready]);

  const count = seen.length;
  const ok = count === 0;
  return (
    <details className="relative text-sm" data-testid="network">
      <summary
        data-testid="network-indicator"
        data-count={count}
        title={t('privacy.explanation')}
        className={`inline-flex cursor-pointer list-none items-center gap-2 rounded-full px-3 py-1 font-medium select-none ${
          ok
            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
            : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-600' : 'bg-amber-600'}`}
        />
        {t('privacy.badge')} · {t('privacy.requests', { count })}
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-[28rem] max-w-[90vw] space-y-2 rounded-md border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <p>{t('privacy.explanation')}</p>
        {ok ? (
          <p className="text-slate-600 dark:text-slate-400">{t('privacy.none')}</p>
        ) : (
          <>
            <p className="font-medium">{t('privacy.listTitle')}</p>
            <ul className="space-y-1" data-testid="network-list">
              {seen.map((r, i) => (
                <li key={i} data-kind={r.kind}>
                  <span className="font-mono break-all">{r.url}</span>
                  <span className="block text-slate-600 dark:text-slate-400">
                    {t(`privacy.kind.${r.kind}`)}{' '}
                    {t('privacy.initiator', { initiator: r.initiator })}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-slate-600 dark:text-slate-400">{t('privacy.noData')}</p>
          </>
        )}
      </div>
    </details>
  );
}
