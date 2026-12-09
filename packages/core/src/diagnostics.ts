/** Severity of a parse or validation finding. */
export type Severity = 'error' | 'warning' | 'info';

/** A finding about the input, always pointing at an exact location. */
export interface Diagnostic {
  severity: Severity;
  /** Stable rule identifier, e.g. `HL7-SYNTAX-001`. */
  code: string;
  /** Human readable message key or text. */
  message: string;
  /** Path in the message, e.g. `PID-3[2].1`. */
  path?: string;
  /** Character offsets in the original input. */
  start?: number;
  end?: number;
}
