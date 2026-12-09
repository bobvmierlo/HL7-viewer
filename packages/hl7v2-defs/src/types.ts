/** Cardinality: `max === -1` means unbounded (repeating). */
export interface Cardinality {
  min: number;
  max: number;
}

export interface ComponentDef {
  name: string;
  dt: string;
  table?: string;
}

export interface DatatypeDef {
  primitive?: boolean;
  components?: ComponentDef[];
}

export interface FieldDef extends Cardinality {
  name: string;
  dt: string;
  table?: string;
}

export interface SegmentDef {
  fields: FieldDef[];
}

export type StructureNode = ({ seg: string } | { group: string }) & Cardinality;

export interface StructureDef {
  kind: 'sequence' | 'choice';
  children: StructureNode[];
}

export interface TableDef {
  name: string;
  /** code -> description (description may be empty when unknown). */
  values: Record<string, string>;
}

export interface VersionDefinitions {
  version: string;
  sources: Record<string, string>;
  datatypes: Record<string, DatatypeDef>;
  segments: Record<string, SegmentDef>;
  groups: Record<string, StructureDef>;
  messages: Record<string, StructureDef>;
  tables: Record<string, TableDef>;
}
