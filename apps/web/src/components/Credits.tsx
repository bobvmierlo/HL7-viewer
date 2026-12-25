import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const SOURCES: Array<{ key: string; links: string[] }> = [
  { key: 'hl7', links: ['https://www.hl7.org', 'https://github.com/panates/node-hl7v2'] },
  { key: 'nl', links: ['https://www.hl7.nl'] },
  { key: 'ihe', links: ['https://www.ihe.net'] },
  {
    key: 'nictiz',
    links: ['https://www.nictiz.nl', 'https://creativecommons.org/licenses/by/4.0/'],
  },
  { key: 'fhir', links: ['https://hl7.org/fhir/R4/'] },
  { key: 'nlcore', links: ['https://simplifier.net/packages/nictiz.fhir.nl.r4.nl-core'] },
  { key: 'dicom', links: ['https://www.dicomstandard.org'] },
  { key: 'software', links: ['https://github.com/bobvmierlo/HL7-viewer'] },
];

const label = (url: string) => url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');

/**
 * Footer link with a dialog that names every source of the definitions and, on request, the full
 * licence texts of everything in the build (loaded on demand, see notices.ts).
 */
export function Credits() {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [notices, setNotices] = useState<string>();

  const open = () => {
    dialog.current?.showModal();
    if (notices === undefined) {
      void import('../notices').then((m) => setNotices(m.default));
    }
  };

  return (
    <>
      <button type="button" className="underline" onClick={open} data-testid="credits-open">
        {t('credits.link')}
      </button>
      <dialog
        ref={dialog}
        data-testid="credits"
        aria-labelledby="credits-title"
        className="m-auto max-h-[85vh] w-[42rem] max-w-[95vw] rounded-lg border border-slate-200 bg-white p-0 text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <div className="space-y-3 p-5">
          <div className="flex items-start justify-between gap-4">
            <h2 id="credits-title" className="text-lg font-semibold">
              {t('credits.title')}
            </h2>
            <button
              type="button"
              className="rounded px-2 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              onClick={() => dialog.current?.close()}
              aria-label={t('credits.close')}
            >
              ✕
            </button>
          </div>
          <ul className="space-y-3">
            {SOURCES.map((s) => (
              <li key={s.key}>
                <p className="font-medium">{t(`credits.${s.key}.title`)}</p>
                <p className="text-slate-700 dark:text-slate-300">{t(`credits.${s.key}.text`)}</p>
                <p className="space-x-3">
                  {s.links.map((url) => (
                    <a
                      key={url}
                      href={url}
                      className="text-teal-700 underline dark:text-teal-400"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {label(url)}
                    </a>
                  ))}
                </p>
              </li>
            ))}
          </ul>
          <p className="text-slate-700 dark:text-slate-300">{t('footer.trademark')}</p>
          <details>
            <summary className="cursor-pointer font-medium">{t('credits.full')}</summary>
            <pre
              data-testid="credits-notices"
              className="mt-2 max-h-80 overflow-auto rounded bg-slate-50 p-3 text-xs whitespace-pre-wrap dark:bg-slate-800"
            >
              {notices ?? t('status.loading')}
            </pre>
          </details>
        </div>
      </dialog>
    </>
  );
}
