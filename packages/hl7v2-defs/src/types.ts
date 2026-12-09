/** Optionality as in the standard: R required, O optional, C conditional, B backward compatible, … */
export type Optionality = 'R' | 'O' | 'C' | 'B' | 'S' | 'X' | 'W';

/** A field of a segment, or a component of a datatype. */
export interface ElementDef {
  name: string;
  /** Datatype; `varies` for OBX-5 (given by OBX-2). */
  dt: string;
  opt?: Optionality;
  /** Maximum repetitions; absent means 1, -1 means unbounded. */
  max?: number;
  /** Maximum length. */
  len?: number;
  /** Conformance length (2.7+). */
  confLen?: number;
  /** HL7 table number, 4 digits (`0001`). */
  table?: string;
}

export interface SegmentDef {
  desc: string;
  /** Index i is field i + 1; null for withdrawn positions. */
  fields: Array<ElementDef | null>;
}

export interface DatatypeDef {
  desc: string;
  /** Components (subvelden); their own datatypes give the subcomponents. Absent for primitives. */
  components?: Array<ElementDef | null>;
}

export interface StructureNode {
  min: number;
  max: number;
  seg?: string;
  group?: string;
  choice?: boolean;
  children?: StructureNode[];
}

export interface MessageDef {
  desc: string;
  children: StructureNode[];
}

export interface VersionDefinitions {
  version: string;
  source: string;
  segments: Record<string, SegmentDef>;
  datatypes: Record<string, DatatypeDef>;
  /** Message structures by name (`ADT_A01`). */
  messages: Record<string, MessageDef>;
  /** Trigger events sharing another structure: `ADT_A04` → `ADT_A01`. */
  events: Record<string, string>;
}

export interface TableDef {
  desc: string;
  values: Record<string, string>;
}

export type Tables = Record<string, TableDef>;
