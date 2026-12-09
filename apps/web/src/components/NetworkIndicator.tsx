import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Counts network requests made after the app became ready, using the Resource Timing API.
 * Gives users a visible, verifiable signal that pasting a message causes no traffic.
 */
export function NetworkIndicator({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!ready) return;
    const observer = new PerformanceObserver((list) => {
      setCount((c) => c + list.getEntries().length);
    });
    observer.observe({ type: 'resource', buffered: false });
    return () => observer.disconnect();
  }, [ready]);

  const ok = count === 0;
  return (
    <span
      data-testid="network-indicator"
      data-count={count}
      title={t('privacy.explanation')}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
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
    </span>
  );
}
