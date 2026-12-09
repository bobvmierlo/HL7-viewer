/** Character offsets in the original input: `input.slice(start, end)` is the raw text. */
export interface Span {
  start: number;
  end: number;
}

export interface Encoding {
  field: string;
  component: string;
  repetition: string;
  escape: string;
  subcomponent: string;
}

/** Subcomponent (sub-subveld): the smallest unit, `raw` is still escaped. */
export interface Subcomponent extends Span {
  raw: string;
}

/** Component (subveld). */
export interface Component extends Span {
  raw: string;
  subcomponents: Subcomponent[];
}

/** One occurrence of a (repeating) field. */
export interface Repetition extends Span {
  raw: string;
  components: Component[];
}

export interface Field extends Span {
  /** Field number as in the standard (`PID-5` → 5; `MSH-1` is the field separator). */
  position: number;
  raw: string;
  repetitions: Repetition[];
}

export interface Segment extends Span {
  id: string;
  /** Fields in order; `fields[i].position` gives the field number. */
  fields: Field[];
}

export interface Message extends Span {
  encoding: Encoding;
  segments: Segment[];
}

export interface ParseResult {
  messages: Message[];
  /** Batch envelope segments (FHS, BHS, BTS, FTS) in input order. */
  batchSegments: Segment[];
  diagnostics: import('@hl7-viewer/core').Diagnostic[];
}
