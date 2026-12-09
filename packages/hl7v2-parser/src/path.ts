export interface PathParts {
  segment: string;
  /** 1-based occurrence of the segment in the message, shown when > 1. */
  segmentIndex?: number;
  field: number;
  /** 1-based repetition, shown when > 1 (or always with `showRepetition`). */
  repetition?: number;
  /** Also show `[1]`: used for fields that repeat, so every repetition has an explicit index. */
  showRepetition?: boolean;
  component?: number;
  subcomponent?: number;
}

/** Format a path like `PID-5`, `PID-3[2].4.1` or `OBX[3]-5.1`. */
export function formatPath(p: PathParts): string {
  let s = p.segment;
  if (p.segmentIndex && p.segmentIndex > 1) s += `[${p.segmentIndex}]`;
  s += `-${p.field}`;
  if (p.repetition && (p.repetition > 1 || p.showRepetition)) s += `[${p.repetition}]`;
  if (p.component !== undefined) s += `.${p.component}`;
  if (p.subcomponent !== undefined) s += `.${p.subcomponent}`;
  return s;
}
