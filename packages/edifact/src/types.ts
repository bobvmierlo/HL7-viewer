import type { Diagnostic } from '@hl7-viewer/core';

/** Character offsets in the original input: `input.slice(start, end)` is the raw text. */
export interface Span {
  start: number;
  end: number;
}

/** Service characters, from UNA or the defaults for the syntax level. */
export interface Delimiters {
  component: string;
  element: string;
  decimal: string;
  /** Release character (escape), usually `?`; empty when the syntax has none. */
  release: string;
  /** Repetition separator (syntax version 4); empty when not used. */
  repetition: string;
  segment: string;
}

/** Component (sub-element). `raw` still holds release characters. */
export interface EdiComponent extends Span {
  raw: string;
}

/** One occurrence of a (repeating) data element. Without repetition there is exactly one. */
export interface EdiRepetition extends Span {
  raw: string;
  components: EdiComponent[];
}

/** Data element, numbered from 1 after the segment tag. */
export interface EdiElement extends Span {
  position: number;
  raw: string;
  repetitions: EdiRepetition[];
}

export interface EdiSegment extends Span {
  tag: string;
  /** Explicit nesting indices after the tag (`BEP:1:1:3` → `['1','1','3']`), as in 3i messages. */
  nesting: string[];
  /** Span of the tag including the nesting indices. */
  tagSpan: Span;
  elements: EdiElement[];
}

/** A message: UNH up to and including UNT. */
export interface EdiMessage extends Span {
  /** Index of the interchange it belongs to, or -1 without UNB. */
  interchange: number;
  /** All segments from UNH to UNT. */
  segments: EdiSegment[];
}

/** An interchange: optional UNA, UNB … UNZ. */
export interface EdiInterchange extends Span {
  /** The UNA string advice, when present (not a segment in the usual sense). */
  una?: Span & { raw: string };
  header?: EdiSegment;
  trailer?: EdiSegment;
  /** Functional group headers and trailers (UNG/UNE), rarely used. */
  groupSegments: EdiSegment[];
  /** Indices into `messages`. */
  messages: number[];
}

export interface EdiParseResult {
  delimiters: Delimiters;
  /** Syntax identifier from UNB, e.g. `UNOA`. */
  syntax: string;
  /** Syntax version number from UNB, e.g. `1`. */
  syntaxVersion: string;
  /** Every segment in input order. */
  segments: EdiSegment[];
  interchanges: EdiInterchange[];
  messages: EdiMessage[];
  diagnostics: Diagnostic[];
}
