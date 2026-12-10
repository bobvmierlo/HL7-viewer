import { useTranslation } from 'react-i18next';
import type { Severity } from '@hl7-viewer/core';
import { SEVERITY_DOT } from '../diagnostics';

/** Small coloured dot for the worst finding at or below a node. */
export function SeverityDot({ severity }: { severity: Severity | undefined }) {
  const { t } = useTranslation();
  if (!severity) return null;
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 self-center rounded-full ${SEVERITY_DOT[severity]}`}
      title={t(`diagnostics.severity.${severity}`)}
      data-severity={severity}
    />
  );
}
