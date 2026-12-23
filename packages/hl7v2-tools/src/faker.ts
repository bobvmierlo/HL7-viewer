import { CITIES, fakeBsn, GIVEN_NAMES, sameShape, STREETS, SURNAMES } from './fake.js';

/** Fictitious values for one anonymisation run, shared by the message formats. */
export class Faker {
  private readonly maps = new Map<string, Map<string, string>>();
  private readonly counters = new Map<string, number>();
  constructor(readonly random: () => number) {}

  /** Same input → same output within one run, so links between messages survive. */
  map(kind: string, original: string, make: (n: number) => string): string {
    let m = this.maps.get(kind);
    if (!m) this.maps.set(kind, (m = new Map()));
    let v = m.get(original);
    if (v === undefined) {
      const n = this.counters.get(kind) ?? Math.floor(this.random() * 1000);
      this.counters.set(kind, n + 1);
      v = make(n);
      m.set(original, v);
    }
    return v;
  }

  pick<T>(list: readonly T[], n: number): T {
    return list[n % list.length]!;
  }

  surname(original: string): readonly [string, string] {
    return this.pick(
      SURNAMES,
      Number(this.map('surname', original.toLowerCase(), (n) => String(n))),
    );
  }
  given(original: string): string {
    return this.map('given', original, (n) => this.pick(GIVEN_NAMES, n));
  }
  street(original: string): string {
    return this.map('street', original, (n) => this.pick(STREETS, n));
  }
  city(original: string): string {
    const fake = this.map('city', original.toLowerCase(), (n) => this.pick(CITIES, n));
    return original === original.toUpperCase() ? fake.toUpperCase() : fake;
  }
  shape(kind: string, original: string): string {
    return this.map(kind, original, () => sameShape(original, this.random));
  }
  bsn(original: string): string {
    return this.map('bsn', original, () => fakeBsn(this.random));
  }
  /** Keep the year and the precision; replace month and day. */
  date(original: string): string {
    return this.map('date', original, () => {
      const m = /^(\d{4})(\d{2})?(\d{2})?(.*)$/.exec(original);
      if (!m) return sameShape(original, this.random);
      const month = String(1 + Math.floor(this.random() * 12)).padStart(2, '0');
      const day = String(1 + Math.floor(this.random() * 28)).padStart(2, '0');
      return `${m[1]}${m[2] ? month : ''}${m[3] ? day : ''}${m[4]!.replace(/\d/g, '0')}`;
    });
  }
  phone(original: string): string {
    // Keep an international prefix such as 0031 or +31, or the leading 0; randomise the rest.
    const m = /^(\+\d{2}|00\d{2}|0)?(.*)$/.exec(original)!;
    return (m[1] ?? '') + this.shape('phone', m[2]!);
  }
}

export function cryptoRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}
