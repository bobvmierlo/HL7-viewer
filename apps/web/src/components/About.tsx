import { useTranslation } from 'react-i18next';
import type { Lang } from '../routes';
import { refPath } from '../routes';

/**
 * What the tool is and does, below the viewer. The prerendered home page has the same text
 * (src/prerender.ts, `aboutHtml`), so search engines read it with and without JavaScript.
 */
export function About({ onReference }: { onReference: () => void }) {
  const { t, i18n } = useTranslation();
  const features = t('about.features', { returnObjects: true }) as Record<
    string,
    { title: string; text: string }
  >;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-8">
      <section
        className="space-y-4 rounded-lg bg-slate-50 p-6 leading-relaxed text-slate-700 dark:bg-slate-900 dark:text-slate-300"
        aria-labelledby="about"
        data-testid="about"
      >
        <h2
          id="about"
          className="border-b border-slate-200 pb-3 text-xl font-bold text-teal-800 dark:border-slate-700 dark:text-teal-300"
        >
          {t('about.heading')}
        </h2>
        <p>{t('about.intro')}</p>
        <h3 className="font-semibold text-teal-800 dark:text-teal-300">
          {t('about.featuresHeading')}
        </h3>
        <ul className="list-disc space-y-2 pl-5">
          {Object.entries(features).map(([key, { title, text }]) => (
            <li key={key}>
              <strong className="text-teal-800 dark:text-teal-300">{title}:</strong> {text}
            </li>
          ))}
        </ul>
        <p>{t('about.audience')}</p>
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
    </div>
  );
}
