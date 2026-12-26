import type { Reference } from '@hl7-viewer/hl7v2-defs';
import type { ParseResult } from '@hl7-viewer/hl7v2-parser';
import { validateInput, type InputValidation } from '@hl7-viewer/hl7v2-validator';
import { applyProfiles } from './apply.js';
import { checkRules } from './rules.js';
import type { Profile } from './types.js';

/** Validate against the base standard with the profiles applied, plus the profiles' rules. */
export function validateWithProfiles(
  result: ParseResult,
  ref: Reference,
  profiles: Profile[],
  forcedVersion?: string,
): InputValidation {
  const profiled = applyProfiles(ref, profiles);
  const validation = validateInput(result, profiled, forcedVersion);
  if (!profiles.some((p) => p.rules?.length)) return validation;
  return {
    ...validation,
    messages: validation.messages.map((mv, i) => {
      if (mv.unchecked) return mv;
      const extra = checkRules(result.messages[i]!, profiles, mv.version, i);
      if (extra.length === 0) return mv;
      const diagnostics = [...mv.diagnostics, ...extra].sort(
        (a, b) => (a.start ?? 0) - (b.start ?? 0),
      );
      return { ...mv, diagnostics };
    }),
  };
}
