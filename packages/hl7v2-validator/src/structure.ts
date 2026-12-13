import type { Diagnostic } from '@hl7-viewer/core';
import type { MessageDef, StructureNode } from '@hl7-viewer/hl7v2-defs';
import type { Segment } from '@hl7-viewer/hl7v2-parser';

/** Wildcard used by a few structures in the definitions. */
const ANY = 'anyHL7Segment';

/** One occurrence of a group: `id` differs between repetitions of the same group. */
export interface GroupRef {
  name: string;
  id: number;
}

export interface StructureMatch {
  diagnostics: Diagnostic[];
  /** Groups (outermost first) per segment index of the message; [] at message level. */
  groups: GroupRef[][];
}

const isZ = (id: string) => id.startsWith('Z');

function contains(node: StructureNode, id: string): boolean {
  if (node.seg) return node.seg === id || node.seg === ANY;
  return (node.children ?? []).some((c) => contains(c, id));
}

/** Can `id` be the first segment of `node`? */
function canStart(node: StructureNode, id: string): boolean {
  if (node.seg) return node.seg === id || node.seg === ANY;
  for (const c of node.children ?? []) {
    if (canStart(c, id)) return true;
    // In a choice every child is an alternative; in a sequence a required child ends the search.
    if (!node.choice && c.min > 0) return false;
  }
  return false;
}

/** First segment of a group, to name what is missing. */
function firstSegment(node: StructureNode): string {
  if (node.seg) return node.seg;
  return node.children?.[0] ? firstSegment(node.children[0]) : '';
}

interface Ctx {
  segs: Array<{ seg: Segment; index: number }>;
  i: number;
  diagnostics: Diagnostic[];
  groups: GroupRef[][];
  nextGroupId: number;
  structure: string;
  paths: string[];
  /** Segment ids that occur somewhere in the structure. */
  inStructure: Set<string>;
}

function report(ctx: Ctx, d: Omit<Diagnostic, 'start' | 'end'>, at: Segment | undefined) {
  ctx.diagnostics.push({ ...d, ...(at ? { start: at.start, end: at.end } : {}) });
}

function unexpected(ctx: Ctx, seg: Segment, index: number): Omit<Diagnostic, 'start' | 'end'> {
  const elsewhere = ctx.inStructure.has(seg.id);
  return {
    severity: 'warning',
    code: elsewhere ? 'HL7-STRUCT-003' : 'HL7-STRUCT-004',
    message: elsewhere ? 'unexpectedSegment' : 'segmentNotInStructure',
    params: { segment: seg.id, structure: ctx.structure },
    path: ctx.paths[index] ?? seg.id,
  };
}

function matchList(
  nodes: StructureNode[],
  ctx: Ctx,
  stack: GroupRef[],
  laterAccepts: (id: string) => boolean,
): void {
  nodes.forEach((node, k) => {
    const rest = (id: string) =>
      nodes.slice(k + 1).some((n) => contains(n, id)) || laterAccepts(id);
    const max = node.max < 0 ? Infinity : node.max;
    let count = 0;
    while (ctx.i < ctx.segs.length && count < max) {
      const { seg, index } = ctx.segs[ctx.i]!;
      if (canStart(node, seg.id)) {
        if (node.seg) {
          ctx.groups[index] = stack;
          ctx.i++;
          count++;
          continue;
        }
        const before = ctx.i;
        const repeatable = count + 1 < max;
        // An optional occurrence is tentative: if it cannot be completed but a later node (or the
        // next repetition of an enclosing group) accepts this segment, undo it and leave the
        // segment to that node. Example: in OML_O21 a second ORC/OBR after an OBR could start
        // PRIOR_RESULT.ORDER_PRIOR, which needs OBX; it is the next ORDER instead.
        const optional = count >= node.min && rest(seg.id);
        const snapshot = optional
          ? {
              diagnostics: ctx.diagnostics.length,
              groups: ctx.groups.slice(),
              nextGroupId: ctx.nextGroupId,
            }
          : undefined;
        // The definitions mark some sequences as choices; treat their children as optional
        // so that both readings match, and require only that something matched.
        const children = node.choice
          ? (node.children ?? []).map((c) => ({ ...c, min: 0 }))
          : (node.children ?? []);
        matchList(
          children,
          ctx,
          [...stack, { name: node.group ?? '', id: ctx.nextGroupId++ }],
          (id) => (repeatable && canStart(node, id)) || rest(id),
        );
        if (
          snapshot &&
          ctx.diagnostics.slice(snapshot.diagnostics).some((d) => d.severity === 'error')
        ) {
          ctx.i = before;
          ctx.diagnostics.length = snapshot.diagnostics;
          ctx.groups = snapshot.groups;
          ctx.nextGroupId = snapshot.nextGroupId;
          break;
        }
        if (ctx.i === before) break;
        count++;
        continue;
      }
      if (rest(seg.id)) break;
      // Not acceptable anywhere from here on: out of order, repeated too often or not in this
      // structure at all. Report and skip it, so the rest of the message is still checked.
      report(ctx, unexpected(ctx, seg, index), seg);
      ctx.i++;
    }
    if (count < node.min) {
      // Point at the segment after which the missing one was expected.
      const at = ctx.segs[ctx.i - 1] ?? ctx.segs[0];
      const anchor = at?.seg;
      const path = at ? ctx.paths[at.index] : undefined;
      if (node.seg) {
        report(
          ctx,
          {
            severity: 'error',
            code: 'HL7-STRUCT-001',
            message: 'missingSegment',
            params: { segment: node.seg, structure: ctx.structure },
            ...(path ? { path } : {}),
          },
          anchor,
        );
      } else {
        report(
          ctx,
          {
            severity: 'error',
            code: 'HL7-STRUCT-002',
            message: 'missingGroup',
            params: {
              group: node.group ?? '',
              segment: firstSegment(node),
              structure: ctx.structure,
            },
            ...(path ? { path } : {}),
          },
          anchor,
        );
      }
    }
  });
}

/**
 * Match the segments of a message against its message structure: order, groups, required and
 * repeating segments. Z-segments are skipped (they may appear anywhere by local agreement).
 * `paths` are the display paths of the segments (`OBX[2]`).
 */
export function matchStructure(
  segments: Segment[],
  paths: string[],
  name: string,
  def: MessageDef,
): StructureMatch {
  const inStructure = new Set<string>();
  const collect = (n: StructureNode) => {
    if (n.seg) inStructure.add(n.seg);
    n.children?.forEach(collect);
  };
  def.children.forEach(collect);

  const ctx: Ctx = {
    // Z-segments are skipped unless a profile placed them in the structure.
    segs: segments
      .map((seg, index) => ({ seg, index }))
      .filter(({ seg }) => !isZ(seg.id) || inStructure.has(seg.id)),
    i: 0,
    diagnostics: [],
    groups: segments.map(() => []),
    nextGroupId: 1,
    structure: name,
    paths,
    inStructure,
  };
  matchList(def.children, ctx, [], () => false);
  // Whatever is left could not be placed after the last node of the structure.
  for (; ctx.i < ctx.segs.length; ctx.i++) {
    const { seg, index } = ctx.segs[ctx.i]!;
    report(ctx, unexpected(ctx, seg, index), seg);
  }
  return { diagnostics: ctx.diagnostics, groups: ctx.groups };
}
