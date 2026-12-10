import type { Severity } from '@hl7-viewer/core';
import type { ElementDef, StructureNode } from '@hl7-viewer/hl7v2-defs';

/** Text in one language, or per language (`nl`, `en`). */
export type Localized = string | Record<string, string>;

/** Changes to a field (`PID-31`) or a datatype component (`XPN.11`). */
export type ElementOverride = Partial<ElementDef>;

/** A segment the profile defines, typically a Z-segment. */
export interface ProfileSegment {
  desc: string;
  /** Index i is field i + 1. */
  fields: Array<ElementDef | null>;
}

/** Where a profile segment may appear in a message structure. */
export interface ProfilePlacement {
  /** Segment to place, e.g. `ZBE`. */
  segment: string;
  /** Message structures (`ADT_A01`), a prefix pattern (`ADT_*`) or `*` for all. */
  structures: string[];
  /** Only for these HL7 versions; absent means every version the profile applies to. */
  versions?: string[];
  /**
   * Insert right after this segment (e.g. `PV1`) at the top level, or inside `group`. With a
   * list, the first one the structure has (`['PV2', 'PV1']`).
   */
  after: string | string[];
  /** Which occurrence of `after` (1-based, default 1), for segments like ROL that appear twice. */
  occurrence?: number;
  /** Group to place it in, e.g. `QUERY_RESPONSE` in ADR_A19. */
  group?: string | undefined;
  min?: number;
  max?: number;
}

/** The kinds of value check a rule can apply. */
export type CheckKind =
  /** Burgerservicenummer: 9 digits passing the 11-test. */
  | 'bsn'
  /** AGB code (Vektis): 8 digits. */
  | 'agb'
  /** UZOVI code: 4 digits. */
  | 'uzovi'
  /** Dutch postcode: `1234 AB` or `1234AB`. */
  | 'postcode'
  /** Value must match `pattern`. */
  | 'pattern'
  /** Value must be one of `values`. */
  | 'oneOf'
  /** At least one repetition of the field must match `when` (or have a value). */
  | 'present';

export interface Rule {
  /** Stable code shown in the findings, e.g. `NL-BSN-001`. */
  id: string;
  severity: Severity;
  /** Field to check: `PID-3`, `OBR-16`. */
  field: string;
  /** Only repetitions where this component (`5`, `4.1`) has one of these values (any case). */
  when?: { component: string; in: string[] };
  /** Only this repetition (1-based), e.g. the first name in PID-5. */
  repetition?: number;
  /**
   * Only when another field of the same segment (or, for another segment, its first occurrence)
   * has one of these values: `{ field: 'PID-31', in: ['Y'] }`.
   */
  if?: { field: string; component?: string; in: string[] };
  /** Component to check (`1`, `9.1`); default the whole first component. */
  component?: string;
  check: CheckKind;
  pattern?: string;
  values?: string[];
  /** Only for these message types (`ADT`, `ORU`). */
  messageTypes?: string[];
  /** Finding text; `{value}` is replaced by the checked value. */
  message: Localized;
}

/**
 * A profile is an overlay on the base standard: it extends tables, adds (Z-)segments, changes
 * fields and adds rules. Profiles stack: base standard → NL base → own site.
 */
export interface Profile {
  /** Unique id, e.g. `nl-base`. */
  id: string;
  name: Localized;
  description?: Localized;
  /** Where the content comes from. */
  sources?: Array<{ title: string; url?: string }>;
  /** HL7 versions the profile applies to; absent means all. */
  versions?: string[];
  /** Table values to add (or, with `replace`, to use instead of the standard ones). */
  tables?: Record<string, { desc?: string; values: Record<string, string>; replace?: boolean }>;
  segments?: Record<string, ProfileSegment>;
  placements?: ProfilePlacement[];
  /** Overrides by `SEG-n` (field) or `DT.n` (datatype component). */
  elements?: Record<string, ElementOverride>;
  rules?: Rule[];
}

export type { StructureNode };
