/**
 * A compact notation for segment and message definitions, close to the tables in the guides:
 *
 *   3035 Party qualifier an..3 M R {SEN=Verzender;REC=Ontvanger} # note
 *   C082 Party identification C A
 *    3039 Party identification, coded an..17 M R
 *
 * One line per data element; a leading space marks a component of the composite above.
 * The number, the format, the usage letter, the codes and the note are optional.
 */
import type {
  EdiComponentDef,
  EdiElementDef,
  EdiFormat,
  EdiSegmentDef,
  Req,
  StructureNode,
  Usage,
} from './types.js';

const LINE =
  /^(\s*)(?:(\d{4}|[A-Z]\d{3}|[A-Z]{2}\d{2})\s+)?(.+?)(?:\s+((?:an|a|n)(?:\.\.)?\d+(?:\.\.\d+)?))?\s+([MC])(?:\s+([RDAONX]))?(?:\s+\{([^}]*)\})?(?:\s+#\s*(.*))?$/i;

export function parseFormat(text: string): EdiFormat | undefined {
  const m = /^(an|a|n)(\.\.)?(\d+)(?:\.\.(\d+))?$/i.exec(text);
  if (!m) return undefined;
  const type = m[1]!.toLowerCase() as EdiFormat['type'];
  const a = Number(m[3]);
  if (m[4]) return { type, min: a, max: Number(m[4]), text };
  return m[2] ? { type, min: 0, max: a, text } : { type, min: a, max: a, text };
}

function parseCodes(text: string | undefined): Record<string, string> | undefined {
  if (!text) return undefined;
  const out: Record<string, string> = {};
  for (const part of text.replace(/^~/, '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    else if (part.trim()) out[part.trim()] = '';
  }
  return out;
}

function parseLine(line: string): { indent: boolean; def: EdiComponentDef } {
  const m = LINE.exec(line);
  if (!m) throw new Error(`EDIFACT definition: cannot read "${line}"`);
  const [, indent, id, name, fmt, req, usage, codes, note] = m;
  const format = fmt ? parseFormat(fmt) : undefined;
  const parsedCodes = parseCodes(codes);
  const def: EdiComponentDef = {
    ...(id ? { id } : {}),
    name: name!.trim(),
    ...(format ? { format } : {}),
    req: req!.toUpperCase() as Req,
    ...(usage ? { usage: usage.toUpperCase() as Usage } : {}),
    ...(parsedCodes ? { codes: parsedCodes } : {}),
    ...(codes?.startsWith('~') ? { openCodes: true } : {}),
    ...(note ? { note: note.trim() } : {}),
  };
  return { indent: indent!.length > 0, def };
}

/** Elements from the notation above. */
export function elements(text: string): EdiElementDef[] {
  const out: EdiElementDef[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('//')) continue;
    const { indent, def } = parseLine(line.trimEnd());
    if (indent) {
      const parent = out[out.length - 1];
      if (!parent) throw new Error(`EDIFACT definition: component without element: "${line}"`);
      (parent.components ??= []).push(def);
    } else out.push(def);
  }
  return out;
}

export function segment(tag: string, name: string, text: string): EdiSegmentDef {
  return { tag, name, elements: elements(text) };
}

/** Same layout as `base`, with other codes or notes for some elements (by position, 1-based). */
export function variant(
  base: EdiSegmentDef,
  changes: Record<string, Partial<EdiComponentDef>>,
  name = base.name,
): EdiSegmentDef {
  const elements = base.elements.map((e) => ({
    ...e,
    ...(e.components ? { components: e.components.map((c) => ({ ...c })) } : {}),
  }));
  for (const [where, change] of Object.entries(changes)) {
    const [el, comp] = where.split('.').map(Number);
    const target = comp ? elements[el! - 1]?.components?.[comp - 1] : elements[el! - 1];
    if (!target) throw new Error(`EDIFACT definition: no element ${where} in ${base.tag}`);
    Object.assign(target, change);
  }
  return { tag: base.tag, name, elements };
}

/**
 * Message structure, one line per segment or group, nesting by indentation:
 *
 *   UNH M1
 *   #1 M9          (group 1, mandatory, at most 9 times)
 *    NAD M1
 *    DTM:bth M1    (segment DTM, definition `DTM:bth`)
 */
export function structure(text: string): StructureNode[] {
  const root: StructureNode[] = [];
  const stack: Array<{ indent: number; children: StructureNode[] }> = [
    { indent: -1, children: root },
  ];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const m = /^(\s*)(\S+)\s+([MC])(\d+)$/.exec(line.trimEnd());
    if (!m) throw new Error(`EDIFACT structure: cannot read "${line}"`);
    const indent = m[1]!.length;
    while (stack[stack.length - 1]!.indent >= indent) stack.pop();
    const parent = stack[stack.length - 1]!.children;
    const req = m[3] as Req;
    const max = Number(m[4]);
    if (m[2]!.startsWith('#')) {
      const node: StructureNode = { kind: 'group', name: m[2]!.slice(1), req, max, children: [] };
      parent.push(node);
      stack.push({ indent, children: node.children });
    } else {
      const [tag, variantKey] = m[2]!.split(':');
      parent.push({
        kind: 'segment',
        tag: tag!,
        ...(variantKey ? { def: m[2]! } : {}),
        req,
        max,
      });
    }
  }
  return root;
}
