import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { copyText } from '../files';

export function CopyButton({
  text,
  label,
  className,
  testId,
}: {
  text: string;
  label?: string;
  className?: string;
  testId?: string;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      data-testid={testId}
      onClick={() => {
        void copyText(text).then((ok) => {
          if (!ok) return;
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? `✓ ${t('tools.copied')}` : (label ?? t('tools.copy'))}
    </button>
  );
}
