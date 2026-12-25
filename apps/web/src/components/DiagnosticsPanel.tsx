import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Diagnostic, Severity } from '@hl7-viewer/core';
import { diagnosticText, SEVERITIES, SEVERITY_DOT, SEVERITY_TEXT } from '../diagnostics';

interface Props {
  /** Findings about the input as a whole (parser, batches). */
  input: Diagnostic[];
  /** Findings for the message shown. */
  message: Diagnostic[];
  version: string | undefined;
  structure: string | undefined;
  onJump: (d: Diagnostic) => void;
  /** Text when there are no findings (default: the HL7 version and structure). */
  noneText?: string;
}

export function DiagnosticsPanel({ input, message, version, structure, onJump, noneText }: Props) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<Record<Severity, boolean>>({
    error: true,
    warning: true,
    info: true,
  });
  const all = [...input, ...message];
  const counts = { error: 0, warning: 0, info: 0 };
  for (const d of all) counts[d.severity]++;
  const visible = all.filter((d) => shown[d.severity]);

  return (
    <section
      className="rounded-md border border-slate-200 text-sm dark:border-slate-700"
      data-testid="diagnostics-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <h2 className="font-semibold">{t('diagnostics.title')}</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('diagnostics.title')}>
          {SEVERITIES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={shown[s]}
              data-testid={`count-${s}`}
              data-count={counts[s]}
              onClick={() => setShown({ ...shown, [s]: !shown[s] })}
              className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
                shown[s]
                  ? 'border-slate-300 dark:border-slate-600'
                  : 'border-dashed border-slate-300 opacity-50 dark:border-slate-700'
              }`}
            >
              <span className={`inline-block h-2 w-2 rounded-full ${SEVERITY_DOT[s]}`} />
              {t(`diagnostics.severityPlural.${s}`)}: {counts[s]}
            </button>
          ))}
        </div>
      </div>
      {all.length === 0 ? (
        <p
          className="px-3 py-2 text-emerald-700 dark:text-emerald-400"
          data-testid="diagnostics-ok"
        >
          ✓{' '}
          {noneText ??
            t('diagnostics.none', {
              version: version ?? '',
              structure: structure ? t('diagnostics.structureSuffix', { structure }) : '',
            })}
        </p>
      ) : (
        <ul
          className="max-h-64 divide-y divide-slate-100 overflow-auto dark:divide-slate-800"
          data-testid="diagnostics"
        >
          {visible.map((d, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onJump(d)}
                className="flex w-full items-baseline gap-2 px-3 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-900"
                data-code={d.code}
                data-path={d.path}
              >
                <span
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${SEVERITY_DOT[d.severity]}`}
                />
                <span className={`w-28 shrink-0 font-medium ${SEVERITY_TEXT[d.severity]}`}>
                  {t(`diagnostics.severity.${d.severity}`)}
                </span>
                <span className="w-32 shrink-0 font-mono text-xs break-words">
                  {d.path ?? (d.messageIndex === undefined ? t('diagnostics.inputLevel') : '')}
                </span>
                <span className="min-w-0 flex-1">
                  {diagnosticText(t, d)}
                  {d.source && (
                    <span
                      className="ml-2 rounded bg-teal-50 px-1 font-mono text-[10px] text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                      data-testid="diagnostic-source"
                    >
                      {d.source}
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">{d.code}</span>
              </button>
            </li>
          ))}
          {visible.length < all.length && (
            <li className="px-3 py-1 text-xs text-slate-500">
              {t('diagnostics.hiddenBySeverity', { count: all.length - visible.length })}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
