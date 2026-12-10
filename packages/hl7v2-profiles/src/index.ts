export type * from './types.js';
export { applyProfiles } from './apply.js';
export { checkRules } from './rules.js';
export { validateWithProfiles } from './validate.js';
export { isValidBsn, isValidPostcode } from './checks.js';
export { parseProfile } from './import.js';
export { NL_BASE } from './nl.js';
export { IHE_PAM } from './ihe.js';

import { IHE_PAM } from './ihe.js';
import { NL_BASE } from './nl.js';
import type { Profile } from './types.js';

/** Profiles that come with the app, in stacking order. */
export const BUILT_IN_PROFILES: readonly Profile[] = [NL_BASE, IHE_PAM];
export {
  assembleSurname,
  formatNlAddress,
  formatNlName,
  formatPostcode,
  nlPatient,
  type NlPatient,
} from './display.js';
