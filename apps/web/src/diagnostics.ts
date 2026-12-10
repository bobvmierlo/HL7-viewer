import type { Diagnostic, Severity } from '@hl7-viewer/core';
import type { TFunction } from 'i18next';

const RANK: Record<Severity, number> = { error: 3, warning: 2, info: 1 };

export const SEVERITIES: readonly Severity[] = ['error', 'warning', 'info'];

export function worse(a: Severity | undefined, b: Severity): Severity {
  return !a || RANK[b] > RANK[a] ? b : a;
}

/** `PID-3[1].5` → `PID`, `PID-3`, `PID-3[1]`, `PID-3[1].5`. */
export function pathPrefixes(path: string): string[] {
  const m = /^([A-Z0-9]{3}(?:\[\d+\])?)(-\d+)?(\[\d+\])?(\.\d+)?(\.\d+)?$/.exec(path);
  if (!m) return [path];
  const out: string[] = [];
  let acc = '';
  for (const part of m.slice(1)) {
    if (!part) continue;
    acc += part;
    out.push(acc);
  }
  return out;
}

/** Worst severity per tree path, including every ancestor of a finding's path. */
export function severityByPath(diagnostics: Diagnostic[]): Map<string, Severity> {
  const map = new Map<string, Severity>();
  for (const d of diagnostics) {
    if (!d.path) continue;
    for (const p of pathPrefixes(d.path)) map.set(p, worse(map.get(p), d.severity));
  }
  return map;
}

/** Text of a finding: a profile rule carries its own text per language, others a message key. */
export function diagnosticText(t: TFunction, d: Diagnostic): string {
  if (d.text) {
    const lang = t('meta.language', { defaultValue: 'en' });
    return d.text[lang] ?? d.text['en'] ?? Object.values(d.text)[0] ?? d.message;
  }
  return t(`diagnostics.${d.message}`, { ...d.params, defaultValue: d.message });
}

export const SEVERITY_DOT: Record<Severity, string> = {
  error: 'bg-red-600',
  warning: 'bg-amber-500',
  info: 'bg-sky-500',
};

export const SEVERITY_TEXT: Record<Severity, string> = {
  error: 'text-red-700 dark:text-red-400',
  warning: 'text-amber-700 dark:text-amber-400',
  info: 'text-sky-700 dark:text-sky-400',
};
