import { useTranslation } from 'react-i18next';
import type { MessageView } from '../model';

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
    <div className="flex flex-col">
      <span className="text-[11px] tracking-wide text-slate-500 uppercase">{label}</span>
      <span className="text-sm font-semibold" data-testid={testId}>
        {value}
      </span>
    </div>
  );
}

export function Summary({ view }: { view: MessageView }) {
  const { t } = useTranslation();
  const counts = new Map<string, number>();
  for (const s of view.segments) counts.set(s.label, (counts.get(s.label) ?? 0) + 1);

  return (
    <section className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Item label={t('summary.messageType')} value={view.messageType} testId="summary-type" />
        <Item label={t('summary.event')} value={view.eventDesc} testId="summary-event" />
        <Item
          label={t('summary.structure')}
          value={view.structure ? `${view.structure.name} — ${view.structure.def.desc}` : undefined}
          testId="summary-structure"
        />
        <Item label={t('summary.controlId')} value={view.controlId} />
        <Item label={t('summary.version')} value={view.requestedVersion} testId="summary-version" />
        <Item label={t('summary.processingId')} value={view.processingId} />
        <Item label={t('summary.timestamp')} value={view.timestamp} />
        <Item label={t('summary.sending')} value={view.sending} />
        <Item label={t('summary.receiving')} value={view.receiving} />
      </div>
      <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
        {[...counts].map(([id, n]) => (n > 1 ? `${id}×${n}` : id)).join(' · ')}
      </p>
      <p className="text-xs text-slate-500">
        {t('summary.definitions', { version: view.defs.version })}
        {!view.exactVersion && (
          <span className="ml-2 text-amber-700 dark:text-amber-400" data-testid="version-fallback">
            ({t('summary.fallback', { requested: view.requestedVersion || '—' })})
          </span>
        )}
      </p>
    </section>
  );
}
