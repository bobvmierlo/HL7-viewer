import { useTranslation } from 'react-i18next';
import { shortProfile } from '@hl7-viewer/fhir';
import type { DocView } from '../docModel';

/** What the findings of a FHIR message are based on, and what they say nothing about. */
export function DocChecks({ profiles, version }: NonNullable<DocView['checks']>) {
  const { t } = useTranslation();
  const known = profiles.some((p) => p.known);
  return (
    <section
      className="rounded-md border border-slate-200 text-sm dark:border-slate-700"
      data-testid="checks"
    >
      <h2 className="border-b border-slate-200 px-3 py-2 font-semibold dark:border-slate-700">
        {t('doc.checks.title')}
      </h2>
      <dl className="space-y-2 px-3 py-2">
        <div>
          <dt className="font-medium">{t('doc.checks.base.title')}</dt>
          <dd>{t('doc.checks.base.text')}</dd>
        </div>
        <div data-testid="checks-profiles">
          <dt className="font-medium">{t('doc.checks.profile.title')}</dt>
          {profiles.length === 0 && <dd>{t('doc.checks.profile.none')}</dd>}
          {profiles.map((p) => (
            <dd key={p.url} title={p.url} className="break-words">
              <span className="font-mono text-xs">{shortProfile(p.url)}</span>:{' '}
              {t(p.known ? 'doc.checks.profile.known' : 'doc.checks.profile.unknown')}
            </dd>
          ))}
          {known && (
            <dd className="text-xs text-slate-600 dark:text-slate-400">
              {t('doc.checks.profile.limits', { version })}
            </dd>
          )}
        </div>
        <div>
          <dt className="font-medium">{t('doc.checks.exchange.title')}</dt>
          <dd>{t('doc.checks.exchange.text')}</dd>
        </div>
      </dl>
    </section>
  );
}
