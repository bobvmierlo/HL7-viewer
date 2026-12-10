/** Severity of a parse or validation finding. */
export type Severity = 'error' | 'warning' | 'info';

/** A finding about the input, always pointing at an exact location. */
export interface Diagnostic {
  severity: Severity;
  /** Stable rule identifier, e.g. `HL7-SYNTAX-001`. */
  code: string;
  /** Message key (translated in the UI) or plain text. */
  message: string;
  /** Values for the placeholders in the translated message. */
  params?: Record<string, string | number>;
  /** Index of the message in the input the finding belongs to; absent for input-level findings. */
  messageIndex?: number;
  /** Path in the message, e.g. `PID-3[2].1`. */
  path?: string;
  /** Character offsets in the original input. */
  start?: number;
  end?: number;
}
