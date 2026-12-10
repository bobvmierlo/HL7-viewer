/** A parsed path like `OBX[2]-5[3].1.2`. Missing parts are undefined. */
export interface PathParts {
  segment: string;
  /** 1-based occurrence of the segment, default 1. */
  segmentIndex: number;
  field?: number;
  /** 1-based repetition, default 1. */
  repetition: number;
  component?: number;
  subcomponent?: number;
}

const PATH = /^([A-Z0-9]{3})(?:\[(\d+)\])?(?:-(\d+)(?:\[(\d+)\])?(?:\.(\d+))?(?:\.(\d+))?)?$/;

export function parsePath(path: string): PathParts | undefined {
  const m = PATH.exec(path);
  if (!m) return undefined;
  const n = (s: string | undefined) => (s === undefined ? undefined : Number(s));
  const field = n(m[3]);
  const component = n(m[5]);
  const subcomponent = n(m[6]);
  return {
    segment: m[1]!,
    segmentIndex: n(m[2]) ?? 1,
    ...(field !== undefined ? { field } : {}),
    repetition: n(m[4]) ?? 1,
    ...(component !== undefined ? { component } : {}),
    ...(subcomponent !== undefined ? { subcomponent } : {}),
  };
}

/** HAPI Terser path: `/.OBX(1)-5(0)-1-2` (repetitions 0-based, components 1-based). */
export function terserPath(p: PathParts): string {
  let s = `/.${p.segment}`;
  if (p.segmentIndex > 1) s += `(${p.segmentIndex - 1})`;
  if (p.field === undefined) return s;
  s += `-${p.field}`;
  if (p.repetition > 1) s += `(${p.repetition - 1})`;
  if (p.component !== undefined) s += `-${p.component}`;
  if (p.subcomponent !== undefined) s += `-${p.subcomponent}`;
  return s;
}

/**
 * Cloverleaf address for a message without groups: `0(0).OBX(1).#5(0).[0].[1]`
 * (segment and field repetitions, components and subcomponents are 0-based).
 */
export function cloverleafPath(p: PathParts): string {
  let s = `0(0).${p.segment}(${p.segmentIndex - 1})`;
  if (p.field === undefined) return s;
  s += `.#${p.field}(${p.repetition - 1})`;
  if (p.component !== undefined) s += `.[${p.component - 1}]`;
  if (p.subcomponent !== undefined) s += `.[${p.subcomponent - 1}]`;
  return s;
}
