import { useTranslation } from 'react-i18next';
import type { Lang } from '../routes';
import { refPath } from '../routes';

/**
 * What the tool is and does, below the viewer. The prerendered home page has the same text
 * (src/prerender.ts, `aboutHtml`), so search engines read it with and without JavaScript.
 */
export function About({ onReference }: { onReference: () => void }) {
  const { t, i18n } = useTranslation();
  const features = t('about.features', { returnObjects: true }) as Record<string, string>;
  return (
    <section
      className="mx-auto max-w-[112rem] space-y-3 px-4 pb-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
      aria-labelledby="about"
      data-testid="about"
    >
      <h2 id="about" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        {t('about.heading')}
      </h2>
      <p>{t('about.intro')}</p>
      <div className="grid gap-x-10 gap-y-3 md:grid-cols-3">
        <div className="space-y-1">
          <h3 className="font-semibold">{t('about.featuresHeading')}</h3>
          <ul className="list-disc space-y-1 pl-5">
            {Object.entries(features).map(([key, text]) => (
              <li key={key}>{text}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-1">
          <h3 className="font-semibold">{t('about.privacyHeading')}</h3>
          <p>{t('about.privacy')}</p>
        </div>
        <div className="space-y-1">
          <h3 className="font-semibold">{t('about.audienceHeading')}</h3>
          <p>{t('about.audience')}</p>
        </div>
      </div>
      {!__OFFLINE__ && (
        <p>
          <a
            className="text-teal-700 underline-offset-2 hover:underline dark:text-teal-400"
            href={refPath(i18n.language as Lang)}
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onReference();
            }}
          >
            {t('about.referenceLink')}
          </a>
        </p>
      )}
    </section>
  );
}
