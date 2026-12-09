import { useTranslation } from 'react-i18next';
import type { VersionDefinitions } from '@hl7-viewer/hl7v2-defs';
import type { MessageSummary } from '../preview';

interface Props {
  summary: MessageSummary;
  defs: VersionDefinitions | undefined;
}

export function Preview({ summary, defs }: Props) {
  const { t } = useTranslation();
  const structureKnown = defs?.messages[summary.structure] !== undefined;

  return (
    <section aria-labelledby="preview-title" className="space-y-3">
      <h2 id="preview-title" className="text-lg font-semibold">
        {t('preview.title')}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">{t('preview.note')}</p>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-medium">{t('preview.version')}</dt>
        <dd data-testid="preview-version">
          {summary.version || '—'}
          {!defs && summary.version && (
            <span className="ml-2 text-slate-500">({t('preview.noDefinitions')})</span>
          )}
        </dd>
        <dt className="font-medium">{t('preview.messageType')}</dt>
        <dd data-testid="preview-type">{summary.messageType || '—'}</dd>
        <dt className="font-medium">{t('preview.structure')}</dt>
        <dd>
          {summary.structure || '—'}
          {defs && summary.structure && !structureKnown && (
            <span className="ml-2 text-amber-700">({t('preview.unknownStructure')})</span>
          )}
        </dd>
      </dl>
      <h3 className="pt-2 font-medium">{t('preview.segments')}</h3>
      <ol className="divide-y divide-slate-200 rounded-md border border-slate-200 font-mono text-sm dark:divide-slate-700 dark:border-slate-700">
        {summary.segments.map((s, i) => {
          const known = defs?.segments[s.id] !== undefined;
          const isZ = s.id.startsWith('Z');
          return (
            <li key={i} className="flex items-center justify-between px-3 py-1.5">
              <span className="font-semibold">{s.id}</span>
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {t('preview.fields', { count: s.fieldCount })} ·{' '}
                {isZ
                  ? t('preview.zSegment')
                  : known
                    ? t('preview.known', { version: defs?.version })
                    : t('preview.unknownSegment')}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
