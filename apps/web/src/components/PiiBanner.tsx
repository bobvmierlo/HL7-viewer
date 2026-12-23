import { useTranslation } from 'react-i18next';
import type { PiiKind } from '@hl7-viewer/hl7v2-tools';
import { smallButton } from './OutputPanel';

export function PiiBanner({
  kinds,
  onAnonymise,
  onDismiss,
}: {
  kinds: PiiKind[];
  /** Undefined when the input cannot be changed (DICOM). */
  onAnonymise: (() => void) | undefined;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-700 dark:bg-amber-950"
      data-testid="pii-banner"
    >
      <p>
        <span className="font-semibold">{t('pii.title')}. </span>
        {t(onAnonymise ? 'pii.text' : 'pii.textView', {
          kinds: kinds.map((k) => t(`pii.kinds.${k}`)).join(', '),
        })}
      </p>
      <div className="flex gap-2">
        {onAnonymise && (
          <button
            type="button"
            className="rounded bg-amber-600 px-2 py-0.5 text-sm text-white hover:bg-amber-700"
            onClick={onAnonymise}
          >
            {t('pii.anonymise')}
          </button>
        )}
        <button type="button" className={smallButton} onClick={onDismiss}>
          {t('pii.dismiss')}
        </button>
      </div>
    </div>
  );
}
