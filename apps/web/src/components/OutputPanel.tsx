import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadText } from '../files';
import { CopyButton } from './CopyButton';

export const smallButton =
  'rounded border border-slate-300 px-2 py-0.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

interface Props {
  title: string;
  text: string;
  filename: string;
  mime: string;
  /** Extra controls above the text (e.g. ACK code). */
  controls?: ReactNode;
  note?: string;
  onOpenInEditor?: () => void;
  onClose: () => void;
}

/** Generated text (ACK, export) with copy, download and close. */
export function OutputPanel(p: Props) {
  const { t } = useTranslation();
  return (
    <section
      className="space-y-2 rounded-md border border-teal-300 p-3 text-sm dark:border-teal-800"
      data-testid="output-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{p.title}</h2>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={p.text} className={smallButton} testId="output-copy" />
          <button
            type="button"
            className={smallButton}
            onClick={() => downloadText(p.filename, p.text, p.mime)}
          >
            {t('tools.download')}
          </button>
          {p.onOpenInEditor && (
            <button type="button" className={smallButton} onClick={p.onOpenInEditor}>
              {t('tools.openInEditor')}
            </button>
          )}
          <button type="button" className={smallButton} onClick={p.onClose}>
            {t('tools.close')}
          </button>
        </div>
      </div>
      {p.controls}
      {p.note && <p className="text-xs text-slate-500">{p.note}</p>}
      <pre
        className="max-h-96 overflow-auto rounded bg-slate-50 p-2 font-mono text-xs whitespace-pre-wrap dark:bg-slate-900"
        data-testid="output-text"
      >
        {p.text}
      </pre>
    </section>
  );
}
