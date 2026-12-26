import type { Diagnostic, Severity } from '@hl7-viewer/core';
import {
  compareVersions,
  componentDef,
  isComposite,
  resolveStructure,
  resolveVersion,
  type ElementDef,
  type Reference,
  type Tables,
  type VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import {
  formatPath,
  getValue,
  unescapeValue,
  type Encoding,
  type Field,
  type Message,
  type ParseResult,
  type Repetition,
  type Segment,
  type Span,
} from '@hl7-viewer/hl7v2-parser';
import { findEscapeProblems } from './escape.js';
import { checkPrimitive, STRICT_PRIMITIVES } from './primitives.js';
import { matchStructure, type GroupRef } from './structure.js';

export interface MessageValidation {
  diagnostics: Diagnostic[];
  /** Groups (outermost first) per segment, from the structure match. */
  groups: GroupRef[][];
  /** Message structure that was checked, e.g. `ADT_A01`. */
  structure?: string;
  /** Definitions version used. */
  version: string;
  /** The separators in MSH-2 are unusable, so nothing after them was checked. */
  unchecked?: true;
}

export interface InputValidation {
  messages: MessageValidation[];
  /** Findings about the input as a whole (parser, batches, duplicate control IDs). */
  input: Diagnostic[];
}

/**
 * Codes that a table allows by pattern rather than by listing: coding systems (0396) include
 * local systems (`L`, `99zzz`) and every HL7 table (`HL7nnnn`).
 */
const TABLE_PATTERNS: Record<string, RegExp> = {
  '0396': /^(L|99[A-Za-z0-9]{1,3}|HL7\d{4}|ISO\d+)$/,
  // The shared tables come from one version; newer version numbers are valid too.
  '0104': /^2\.\d+(\.\d+)?$/,
};

const tableHasValues = new WeakMap<object, boolean>();
function hasValues(values: Record<string, string>): boolean {
  let v = tableHasValues.get(values);
  if (v === undefined) {
    v = Object.keys(values).length > 0;
    tableHasValues.set(values, v);
  }
  return v;
}

/** Coded datatypes whose first component is a code from the field's table. */
const CODED = new Set(['CE', 'CWE', 'CNE', 'CF', 'CK']);

interface Base {
  segment: string;
  segmentIndex: number;
  field: number;
}

type Path = string | (() => string);

class Collector {
  readonly diagnostics: Diagnostic[] = [];
  constructor(private readonly messageIndex: number | undefined) {}
  add(
    severity: Severity,
    code: string,
    message: string,
    pathOf: Path | undefined,
    span: Span | undefined,
    params?: Record<string, string | number>,
  ) {
    // Paths are only formatted for actual findings: most values have none.
    const path = typeof pathOf === 'function' ? pathOf() : pathOf;
    this.diagnostics.push({
      severity,
      code,
      message,
      ...(path ? { path } : {}),
      ...(span ? { start: span.start, end: span.end } : {}),
      ...(params ? { params } : {}),
      ...(this.messageIndex !== undefined ? { messageIndex: this.messageIndex } : {}),
    });
  }
}

interface FieldCtx {
  out: Collector;
  defs: VersionDefinitions;
  tables: Tables;
  enc: Encoding;
}

function lengthLimit(def: ElementDef): number | undefined {
  return def.len ?? def.confLen;
}

/** Check a leaf value (no further components) against datatype, table and length. */
/**
 * A coded value is checked against the field's table only when its coding system is empty or an
 * HL7 table (`HL70496`); codes from another system (`LOCAL`, `99ZH`, `SNM`) are not in it.
 */
function hl7Coded(system: string | undefined): boolean {
  return !system || /^HL7\d*$/i.test(system);
}

function checkLeaf(
  ctx: FieldCtx,
  raw: string,
  span: Span,
  path: Path,
  dt: string | undefined,
  def: ElementDef | undefined,
  codedTable?: string,
) {
  if (raw === '') return;
  if (dt) {
    const p = checkPrimitive(dt, raw);
    if (p) ctx.out.add('error', p.code, p.message, path, span, { value: raw, datatype: dt });
  }
  const table = def?.table ?? codedTable;
  const values = table ? ctx.tables[table]?.values : undefined;
  if (
    table &&
    values &&
    hasValues(values) &&
    raw !== '""' &&
    !(raw in values) &&
    !TABLE_PATTERNS[table]?.test(raw)
  ) {
    // HL7-defined tables (ID) are closed; user-defined tables (IS) and coded fields may hold
    // local codes, so those are only informational.
    const severity: Severity = dt === 'ID' && !codedTable ? 'warning' : 'info';
    ctx.out.add(severity, 'HL7-TYPE-006', 'codeNotInTable', path, span, {
      value: raw,
      table,
      tableName: ctx.tables[table]?.desc ?? '',
    });
  }
}

function checkLength(ctx: FieldCtx, raw: string, span: Span, path: Path, def: ElementDef) {
  const limit = lengthLimit(def);
  // The decoded value is never longer than the raw one.
  if (!limit || raw.length <= limit) return;
  const length = unescapeValue(raw, ctx.enc).length;
  if (length > limit) {
    ctx.out.add('warning', 'HL7-FIELD-003', 'tooLong', path, span, { length, max: limit });
  }
}

function checkRepetition(
  ctx: FieldCtx,
  rep: Repetition,
  repPath: { base: Base; repetition: number; showRepetition: boolean },
  dt: string | undefined,
  def: ElementDef,
) {
  const path = () => formatPath({ ...repPath.base, ...repPath });
  checkLength(ctx, rep.raw, rep, path, def);
  if (!dt) return;

  if (!isComposite(ctx.defs, dt)) {
    if (rep.components.length > 1 && STRICT_PRIMITIVES.has(dt)) {
      ctx.out.add('warning', 'HL7-FIELD-009', 'componentsInPrimitive', path, rep, { datatype: dt });
      return;
    }
    checkLeaf(ctx, rep.raw, rep, path, dt, def);
    return;
  }

  const compDefs = ctx.defs.datatypes[dt]?.components ?? [];
  rep.components.forEach((comp, ci) => {
    const component = ci + 1;
    const cpath = () => formatPath({ ...repPath.base, ...repPath, component });
    const cdef = componentDef(ctx.defs, dt, component);
    if (!cdef) {
      if (comp.raw !== '') {
        ctx.out.add('warning', 'HL7-FIELD-006', 'extraComponent', cpath, comp, {
          datatype: dt,
          max: compDefs.length,
        });
      }
      return;
    }
    checkLength(ctx, comp.raw, comp, cpath, cdef);
    if (isComposite(ctx.defs, cdef.dt)) {
      const subDefs = ctx.defs.datatypes[cdef.dt]?.components ?? [];
      comp.subcomponents.forEach((sub, si) => {
        const subcomponent = si + 1;
        const spath = () => formatPath({ ...repPath.base, ...repPath, component, subcomponent });
        const sdef = componentDef(ctx.defs, cdef.dt, subcomponent);
        if (!sdef) {
          if (sub.raw !== '') {
            ctx.out.add('warning', 'HL7-FIELD-007', 'extraSubcomponent', spath, sub, {
              datatype: cdef.dt,
              max: subDefs.length,
            });
          }
          return;
        }
        checkLeaf(ctx, sub.raw, sub, spath, leafType(cdef.dt, subcomponent, sdef.dt), sdef);
      });
    } else {
      checkLeaf(
        ctx,
        comp.raw,
        comp,
        cpath,
        leafType(dt, component, cdef.dt),
        cdef,
        component === 1 && CODED.has(dt) && hl7Coded(rep.components[2]?.raw)
          ? def.table
          : undefined,
      );
    }
  });

  // Required components, only when the field itself has a value.
  if (rep.raw !== '') {
    compDefs.forEach((cdef, ci) => {
      if (cdef?.opt !== 'R') return;
      const comp = rep.components[ci];
      // MSH-9.3 has its own finding, which also names the structure used (checkMessageStructure).
      if (repPath.base.segment === 'MSH' && repPath.base.field === 9 && ci === 2) return;
      if (!comp || comp.raw === '') {
        const component = ci + 1;
        ctx.out.add(
          'warning',
          'HL7-FIELD-008',
          'requiredComponentMissing',
          () => formatPath({ ...repPath.base, ...repPath, component }),
          comp ?? { start: rep.end, end: rep.end },
          { name: cdef.name, component },
        );
      }
    });
  }
}

/** Datatype to check a leaf as: TS.1 is a date/time even where older versions call it ST. */
function leafType(parentDt: string, position: number, dt: string): string {
  return parentDt === 'TS' && position === 1 ? 'DTM' : dt;
}

function checkField(
  ctx: FieldCtx,
  seg: Segment,
  base: Base,
  def: ElementDef,
  field: Field | undefined,
  obx2: string,
) {
  const path = () => formatPath(base);
  const empty = !field || field.raw === '';
  if (empty) {
    if (def.opt === 'R') {
      ctx.out.add(
        'error',
        'HL7-FIELD-001',
        'requiredMissing',
        path,
        field ?? { start: seg.end, end: seg.end },
        { name: def.name },
      );
    }
    return;
  }
  if (def.opt === 'W' || def.opt === 'X') {
    ctx.out.add('warning', 'HL7-FIELD-005', 'withdrawnField', path, field, {
      name: def.name,
      opt: def.opt,
    });
  }

  for (const rep of field.repetitions) {
    for (const p of findEscapeProblems(rep.raw, ctx.enc)) {
      ctx.out.add(
        p.kind === 'unterminated' ? 'error' : 'warning',
        p.kind === 'unterminated' ? 'HL7-SYNTAX-006' : 'HL7-SYNTAX-005',
        p.kind === 'unterminated' ? 'unterminatedEscape' : 'unknownEscape',
        path,
        { start: rep.start + p.offset, end: rep.start + p.offset + p.length },
        { sequence: p.sequence },
      );
    }
  }

  const max = def.max === undefined ? 1 : def.max < 0 ? Infinity : def.max;
  if (field.repetitions.length > max) {
    ctx.out.add(
      'error',
      'HL7-FIELD-002',
      'tooManyRepetitions',
      path,
      { start: field.repetitions[max]!.start, end: field.end },
      { count: field.repetitions.length, max },
    );
  }

  let dt: string | undefined = def.dt;
  if (dt === 'varies') dt = obx2 && ctx.defs.datatypes[obx2] ? obx2 : undefined;
  const showRepetition = field.repetitions.length > 1;
  field.repetitions.forEach((rep, ri) => {
    if (rep.raw === '') return;
    checkRepetition(ctx, rep, { base, repetition: ri + 1, showRepetition }, dt, def);
  });
}

function checkSegment(ctx: FieldCtx, seg: Segment, segmentIndex: number, segPath: string) {
  const segDef = ctx.defs.segments[seg.id];
  if (!segDef) {
    if (!seg.id.startsWith('Z')) {
      ctx.out.add('warning', 'HL7-STRUCT-005', 'unknownSegment', segPath, seg, {
        segment: seg.id,
        version: ctx.defs.version,
      });
    }
    return;
  }
  const header = seg.id === 'MSH';
  const byPosition = new Map(seg.fields.map((f) => [f.position, f]));
  const obx2 =
    seg.id === 'OBX' ? (byPosition.get(2)?.repetitions[0]?.components[0]?.raw ?? '') : '';
  const last = Math.max(segDef.fields.length, seg.fields[seg.fields.length - 1]?.position ?? 0);
  for (let position = 1; position <= last; position++) {
    if (header && position <= 2) continue; // separators, checked by the parser
    const base = { segment: seg.id, segmentIndex, field: position };
    const def = segDef.fields[position - 1] ?? undefined;
    const field = byPosition.get(position);
    if (!def) {
      if (field && field.raw !== '') {
        ctx.out.add('warning', 'HL7-FIELD-004', 'fieldNotDefined', formatPath(base), field, {
          segment: seg.id,
          version: ctx.defs.version,
        });
      }
      continue;
    }
    checkField(ctx, seg, base, def, field, obx2);
  }
}

/**
 * MSH-2 holds the component, repetition, escape and subcomponent separators; v2.7 added a fifth
 * (truncation). Returns false when the message cannot be split reliably with these characters.
 */
function checkEncoding(out: Collector, raw: string, span: Span | undefined, version: string) {
  const add = (severity: Severity, message: string, params?: Record<string, string | number>) =>
    out.add(severity, 'HL7-SYNTAX-007', message, 'MSH-2', span, params);
  const chars = [...raw];
  if (chars.length < 2) {
    add('error', 'encodingMissing');
    return false;
  }
  if (chars.some((c) => /[\p{L}\p{N}\s]/u.test(c))) {
    add('error', 'encodingInvalid', { value: raw });
    return false;
  }
  if (new Set(chars).size < chars.length) {
    add('error', 'encodingDuplicate', { value: raw });
    return false;
  }
  // The escape and subcomponent characters may be left out when a message does not use them.
  if (chars.length < 4) add('info', 'encodingShort', { value: raw });
  const max = compareVersions(version, '2.7') >= 0 ? 5 : 4;
  if (chars.length > max) add('warning', 'encodingLong', { value: raw, max });
  return true;
}

/** MSH-9.3 against the message type and event; `used` is the structure the message is checked as. */
function checkMessageStructure(
  out: Collector,
  defs: VersionDefinitions,
  field: Field | undefined,
  given: { type: string; event: string; structure: string },
  used: string,
) {
  const dt = defs.segments['MSH']?.fields[8]?.dt;
  const def = componentDef(defs, dt, 3);
  // Before v2.3.1 there is no MSH-9.3. A general acknowledgment (`ACK`) may leave it out.
  if (!def) return;
  const messageType = [given.type, given.event].filter(Boolean).join('^');
  if (!given.structure) {
    const required = def.opt === 'R';
    if (given.type === 'ACK' && !required) return;
    out.add(
      required ? 'warning' : 'info',
      'HL7-MSG-006',
      'messageStructureMissing',
      'MSH-9.3',
      field,
      { used },
    );
    return;
  }
  const byEvent = given.event ? `${given.type}_${given.event}` : '';
  const expected = defs.messages[byEvent] ? byEvent : defs.events[byEvent];
  const actual = defs.messages[given.structure] ? given.structure : defs.events[given.structure];
  if (!expected || actual === expected) return;
  out.add(
    'warning',
    'HL7-MSG-007',
    'messageStructureMismatch',
    'MSH-9.3',
    field?.repetitions[0]?.components[2] ?? field,
    { structure: given.structure, messageType, expected, used },
  );
}

/**
 * Validate one message: version, structure, segments, fields, components and values. With
 * `forcedVersion` it is checked against that version instead of the one in MSH-12.
 */
export function validateMessage(
  message: Message,
  ref: Reference,
  messageIndex?: number,
  forcedVersion?: string,
): MessageValidation {
  const out = new Collector(messageIndex);
  const msh = message.segments[0];
  const requested = getValue(message, 'MSH', 12);
  const { version: ownVersion, exact } = resolveVersion(requested);
  const version = forcedVersion && ref.versions.has(forcedVersion) ? forcedVersion : ownVersion;
  const defs = ref.versions.get(version)!;
  const mshField = (n: number) => msh?.fields.find((f) => f.position === n);

  if (!requested) {
    out.add('warning', 'HL7-MSG-001', 'versionMissing', 'MSH-12', mshField(12) ?? msh, {
      used: version,
    });
  } else if (!exact) {
    out.add('info', 'HL7-MSG-002', 'versionFallback', 'MSH-12', mshField(12), {
      requested,
      used: version,
    });
  }

  const encoding = mshField(2);
  if (!checkEncoding(out, encoding?.raw ?? '', encoding ?? msh, version)) {
    // Everything after this would be split in the wrong places: one clear finding instead.
    return {
      diagnostics: out.diagnostics.filter((d) => d.path === 'MSH-2'),
      groups: message.segments.map(() => []),
      version,
      unchecked: true,
    };
  }

  const counts = new Map<string, number>();
  const occurrences = message.segments.map((s) => {
    const n = (counts.get(s.id) ?? 0) + 1;
    counts.set(s.id, n);
    return n;
  });
  const paths = message.segments.map((s, i) =>
    occurrences[i]! > 1 ? `${s.id}[${occurrences[i]}]` : s.id,
  );

  // Structure.
  const type = getValue(message, 'MSH', 9, 1);
  const event = getValue(message, 'MSH', 9, 2);
  const structureName = getValue(message, 'MSH', 9, 3);
  const structure = resolveStructure(defs, type, event, structureName);
  let groups: GroupRef[][] = message.segments.map(() => []);
  if (structure) {
    checkMessageStructure(
      out,
      defs,
      mshField(9),
      { type, event, structure: structureName },
      structure.name,
    );
    const match = matchStructure(message.segments, paths, structure.name, structure.def);
    groups = match.groups;
    for (const d of match.diagnostics) {
      out.diagnostics.push(messageIndex !== undefined ? { ...d, messageIndex } : d);
    }
  } else if (type) {
    out.add('warning', 'HL7-MSG-003', 'structureUnknown', 'MSH-9', mshField(9), {
      messageType: [type, event].filter(Boolean).join('^'),
      version,
    });
  }

  // Segments and fields.
  const ctx: FieldCtx = { out, defs, tables: ref.tables, enc: message.encoding };
  message.segments.forEach((seg, i) => checkSegment(ctx, seg, occurrences[i]!, paths[i]!));

  out.diagnostics.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  return {
    diagnostics: out.diagnostics,
    groups,
    ...(structure ? { structure: structure.name } : {}),
    version,
  };
}

const fieldValue = (seg: Segment, n: number) =>
  seg.fields.find((f) => f.position === n)?.repetitions[0]?.components[0]?.raw ?? '';

/** Validate every message of a parse result, plus batch counts and duplicate control IDs. */
export function validateInput(
  result: ParseResult,
  ref: Reference,
  forcedVersion?: string,
): InputValidation {
  const messages = result.messages.map((m, i) => validateMessage(m, ref, i, forcedVersion));
  const input: Diagnostic[] = [...result.diagnostics];

  // MSH-10 must be unique within the input (a batch is sent as one unit).
  const seen = new Map<string, number>();
  result.messages.forEach((m, i) => {
    const id = getValue(m, 'MSH', 10);
    if (!id) return;
    const first = seen.get(id);
    if (first === undefined) {
      seen.set(id, i);
      return;
    }
    const msh = m.segments[0];
    const f = msh?.fields.find((x) => x.position === 10);
    messages[i]!.diagnostics.push({
      severity: 'warning',
      code: 'HL7-MSG-004',
      message: 'duplicateControlId',
      path: 'MSH-10',
      ...(f ? { start: f.start, end: f.end } : {}),
      params: { id, first: first + 1 },
      messageIndex: i,
    });
  });

  // Batch trailers: BTS-1 counts messages in the batch, FTS-1 counts batches in the file.
  const checkCount = (
    openId: string,
    closeId: string,
    count: (from: number, to: number) => number,
  ) => {
    let open: Segment | undefined;
    for (const seg of result.batchSegments) {
      if (seg.id === openId) open = seg;
      if (seg.id !== closeId) continue;
      const expected = fieldValue(seg, 1);
      const actual = count(open?.end ?? -1, seg.start);
      if (expected !== '' && Number(expected) !== actual) {
        const f = seg.fields.find((x) => x.position === 1);
        input.push({
          severity: 'warning',
          code: 'HL7-MSG-005',
          message: 'batchCount',
          path: `${closeId}-1`,
          ...(f ? { start: f.start, end: f.end } : {}),
          params: { segment: closeId, expected, actual },
        });
      }
      open = undefined;
    }
  };
  checkCount(
    'BHS',
    'BTS',
    (from, to) => result.messages.filter((m) => m.start > from && m.start < to).length,
  );
  checkCount(
    'FHS',
    'FTS',
    (from, to) =>
      result.batchSegments.filter((s) => s.id === 'BHS' && s.start > from && s.start < to).length,
  );

  return { messages, input };
}

/** Number of findings per severity. */
export function countBySeverity(diagnostics: Diagnostic[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const d of diagnostics) counts[d.severity]++;
  return counts;
}
