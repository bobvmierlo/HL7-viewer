/** M = mandatory (3i: V, verplicht), C = conditional. */
export type Req = 'M' | 'C';

/**
 * How a guide says an element is used, on top of M/C: R required, D dependent on other
 * elements, A advised, O optional, N not used, X never used. Absent: no guidance.
 */
export type Usage = 'R' | 'D' | 'A' | 'O' | 'N' | 'X';

export interface EdiFormat {
  type: 'a' | 'n' | 'an';
  min: number;
  max: number;
  /** As written in the guide, e.g. `an..35` or `N4`. */
  text: string;
}

export interface EdiComponentDef {
  /** UN data element number such as `3036`, or absent (3i elements have no numbers). */
  id?: string;
  name: string;
  format?: EdiFormat;
  req: Req;
  usage?: Usage;
  /** Allowed codes with their meaning, when the guide lists them. */
  codes?: Record<string, string>;
  /** The codes are examples ("zie codelijst"): other values are not reported. */
  openCodes?: boolean;
  /** Short note from the guide, e.g. what a generic element holds in this message. */
  note?: string;
}

export interface EdiElementDef extends EdiComponentDef {
  /** Components of a composite data element. */
  components?: EdiComponentDef[];
}

export interface EdiSegmentDef {
  tag: string;
  name: string;
  elements: EdiElementDef[];
}

export type StructureNode =
  | {
      kind: 'segment';
      tag: string;
      /** Key in `segments` when not the tag itself. */ def?: string;
      req: Req;
      max: number;
    }
  | { kind: 'group'; name: string; req: Req; max: number; children: StructureNode[] };

export interface EdiMessageDef {
  /** Unique id, e.g. `MEDLAB-1` or `MEDSPE-3.1`. */
  id: string;
  /** Message type from UNH (0065). */
  type: string;
  /** Version as shown, e.g. `1 (3i)` or `3.1`. */
  version: string;
  /** Short description per language. */
  title: { nl: string; en: string };
  /** 3i messages use their own segments and explicit nesting indices after the tag. */
  family: '3i' | 'un';
  /** UNH values that select this definition besides the type (UN family: version, release, agency, association code). */
  unh?: { version: string; release: string; agency: string; assoc: string };
  /** Where the definition comes from, shown in the interface. */
  source: string;
  /** Segment definitions by key (normally the tag; `DTM:bth` for a variant). */
  segments: Record<string, EdiSegmentDef>;
  structure: StructureNode[];
}
