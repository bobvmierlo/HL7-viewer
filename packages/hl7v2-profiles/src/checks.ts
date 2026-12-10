/** Burgerservicenummer: 9 digits, weighted sum 9..2 minus the last digit divisible by 11. */
export function isValidBsn(value: string): boolean {
  if (!/^\d{9}$/.test(value) || value === '000000000') return false;
  const d = [...value].map(Number);
  const sum = d.slice(0, 8).reduce((acc, x, i) => acc + x * (9 - i), 0) - d[8]!;
  return sum % 11 === 0;
}

/** Dutch postcode: four digits (not starting with 0), optional space, two letters. */
export function isValidPostcode(value: string): boolean {
  return /^[1-9]\d{3} ?(?!SA|SD|SS)[A-Z]{2}$/i.test(value);
}

export const DIGITS: Record<'agb' | 'uzovi', number> = {
  agb: 8,
  uzovi: 4,
};

export function hasDigits(value: string, count: number): boolean {
  return value.length === count && /^\d+$/.test(value);
}
