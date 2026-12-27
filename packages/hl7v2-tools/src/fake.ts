/** Fictitious Dutch-style data for anonymisation. Common names, no real persons. */

export const SURNAMES: ReadonlyArray<readonly [prefix: string, name: string]> = [
  ['', 'Jansen'],
  ['de', 'Vries'],
  ['van', 'Dijk'],
  ['', 'Bakker'],
  ['', 'Visser'],
  ['', 'Smit'],
  ['', 'Meijer'],
  ['de', 'Boer'],
  ['', 'Mulder'],
  ['de', 'Groot'],
  ['', 'Bos'],
  ['', 'Vos'],
  ['', 'Peters'],
  ['', 'Hendriks'],
  ['van', 'Leeuwen'],
  ['', 'Dekker'],
  ['', 'Brouwer'],
  ['de', 'Wit'],
  ['', 'Dijkstra'],
  ['', 'Smits'],
  ['de', 'Graaf'],
  ['van der', 'Meer'],
  ['van der', 'Linden'],
  ['', 'Kok'],
  ['', 'Jacobs'],
  ['de', 'Haan'],
  ['', 'Vermeulen'],
  ['van den', 'Heuvel'],
  ['van der', 'Veen'],
  ['van den', 'Berg'],
];

export const GIVEN_NAMES: readonly string[] = [
  'Anna',
  'Bram',
  'Daan',
  'Emma',
  'Femke',
  'Gijs',
  'Hanna',
  'Isa',
  'Jesse',
  'Julia',
  'Lars',
  'Lotte',
  'Milan',
  'Noor',
  'Olaf',
  'Pien',
  'Ruben',
  'Sanne',
  'Thijs',
  'Vera',
  'Wouter',
  'Yara',
  'Bas',
  'Eva',
  'Koen',
  'Lieke',
  'Niels',
  'Roos',
  'Stijn',
  'Tess',
];

export const STREETS: readonly string[] = [
  'Dorpsstraat',
  'Kerkstraat',
  'Schoolstraat',
  'Molenweg',
  'Stationsweg',
  'Julianastraat',
  'Beatrixlaan',
  'Kastanjelaan',
  'Lindelaan',
  'Parallelweg',
  'Nieuwstraat',
  'Hoofdstraat',
  'Wilhelminastraat',
  'Prinses Irenestraat',
  'Eikenlaan',
  'Berkenlaan',
  'Sportlaan',
  'Raadhuisplein',
];

export const CITIES: readonly string[] = [
  'Testdorp',
  'Voorbeeldstad',
  'Proefwijk',
  'Nergenshuizen',
  'Ergenswaard',
  'Fictiedam',
  'Oefenveen',
  'Demohoven',
  'Monsterbroek',
  'Schijnvliet',
];

/** Valid BSN (11-proef) in the 9999xxxxx range that is commonly used for testing. */
export function fakeBsn(random: () => number): string {
  for (;;) {
    const digits = [9, 9, 9, 9, ...Array.from({ length: 4 }, () => Math.floor(random() * 10))];
    const sum = digits.reduce((acc, d, i) => acc + d * (9 - i), 0);
    const check = sum % 11;
    if (check <= 9) return [...digits, check].join('');
  }
}

/** The Dutch "11-proef" for a BSN. */
export function isValidBsn(value: string): boolean {
  if (!/^\d{9}$/.test(value)) return false;
  const d = [...value].map(Number);
  const sum = d.slice(0, 8).reduce((acc, x, i) => acc + x * (9 - i), 0) - d[8]!;
  return sum % 11 === 0 && value !== '000000000';
}

/** Replace digits and letters at random, keeping punctuation, length and letter case. */
export function sameShape(value: string, random: () => number): string {
  let out = '';
  for (const ch of value) {
    if (/\d/.test(ch)) out += String(Math.floor(random() * 10));
    else if (/\p{Lu}/u.test(ch)) out += String.fromCharCode(65 + Math.floor(random() * 26));
    else if (/\p{L}/u.test(ch)) out += String.fromCharCode(97 + Math.floor(random() * 26));
    else out += ch;
  }
  return out;
}
