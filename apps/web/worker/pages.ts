/** The owner's pages (login and visitor numbers): plain HTML and CSS, without any script. */
import { FEATURES, VISITS_PAGE, type Feature } from '../src/visitPaths';

export interface Count {
  /** `YYYY-MM-DD` or `YYYY-MM`. */
  period: string;
  visitors: number;
}

export interface StoredFeedback {
  id: number;
  /** `YYYY-MM-DD` */
  day: string;
  message: string;
  /** E-mail address, or empty. */
  contact: string;
}

export interface Totals {
  counts: Count[];
  /** Per month (`YYYY-MM`): a trait or function from visitPaths.ts, or `country-NL`. */
  tags: Array<{ month: string; tag: string; visitors: number }>;
  /** Newest first. */
  feedback: StoredFeedback[];
}

const FEATURE_NAMES: Record<Feature, string> = {
  hl7: 'HL7 v2-bericht bekijken',
  edifact: 'EDIFACT-bericht bekijken',
  fhir: 'FHIR-resource bekijken',
  hl7v3: 'CDA/HL7 v3 bekijken',
  dicom: 'DICOM-bestand bekijken',
  example: 'Voorbeeld laden',
  grid: 'Tabelweergave',
  search: 'Zoeken in bericht',
  edit: 'Waarde bewerken',
  anonymise: 'Anonimiseren',
  ack: 'ACK maken',
  json: 'Export naar JSON',
  xml: 'Export naar XML',
  compare: 'Vergelijken',
  reference: 'Naslag',
  profile: 'Profiel kiezen of importeren',
};

const STYLE = `
:root{color-scheme:light dark;--page:#f8fafc;--card:#fff;--ink:#0f172a;--soft:#475569;--line:#e2e8f0;--field:#94a3b8;--accent:#0f766e;--bar:#0d9488;--bad:#b91c1c}
@media(prefers-color-scheme:dark){:root{--page:#020617;--card:#0f172a;--ink:#f1f5f9;--soft:#94a3b8;--line:#1e293b;--field:#64748b;--accent:#5eead4;--bar:#14a08f;--bad:#fca5a5}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
h1,h2,h3,p{margin:0}h1{font-size:1.5rem;line-height:1.25}h2,h3{font-size:1rem}
a{color:var(--accent)}
.soft{color:var(--soft);font-size:.875rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:.75rem;padding:1.25rem}
button{font:inherit;cursor:pointer;border-radius:.5rem;padding:.5rem 1rem;border:1px solid var(--line);background:var(--card);color:var(--ink)}
button.main{background:#0f766e;border-color:#0f766e;color:#fff;font-weight:600;width:100%}
button.main:hover{background:#115e59}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.login{min-height:100vh;display:grid;place-content:center;justify-items:center;gap:1.25rem;padding:1rem;text-align:center}
.login .card{width:min(22rem,calc(100vw - 2rem));padding:1.75rem;display:grid;gap:1.25rem}
.login img{margin:0 auto}
.login form{display:grid;gap:1rem;text-align:left}
.login label{display:grid;gap:.375rem;font-size:.875rem;font-weight:600}
.login input{font:inherit;font-weight:400;padding:.5rem .75rem;border:1px solid var(--field);border-radius:.5rem;background:var(--page);color:var(--ink);width:100%}
.bad{color:var(--bad);font-size:.875rem}
.stats{max-width:60rem;margin:0 auto;padding:1.5rem 1rem 3rem;display:grid;grid-template-columns:minmax(0,1fr);gap:1rem}
header{display:flex;align-items:center;gap:.75rem}header div{flex:1}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));gap:1rem}
.tile strong{display:block;font-size:2rem;line-height:1.25;font-weight:600}
.plot{position:relative;height:12rem;margin:1.5rem 0 0 2.5rem}
.tick{position:absolute;left:0;right:0;border-top:1px solid var(--line)}
.tick span{position:absolute;right:100%;margin-right:.5rem;transform:translateY(-50%);color:var(--soft);font-size:.75rem}
.bars{position:absolute;inset:0;display:flex}
.col{position:relative;flex:1;display:flex;align-items:flex-end;justify-content:center;min-width:0}
.col i{display:block;width:calc(100% - 2px);max-width:24px;background:var(--bar);border-radius:4px 4px 0 0}
.col:hover{background:color-mix(in srgb,var(--bar) 12%,transparent)}
.tip{display:none;position:absolute;z-index:1;bottom:calc(100% + .25rem);left:50%;transform:translateX(-50%);white-space:nowrap;background:var(--ink);color:var(--card);border-radius:.375rem;padding:.25rem .5rem;font-size:.75rem;pointer-events:none}
.start .tip{left:0;transform:none}.end .tip{left:auto;right:0;transform:none}
.col:hover .tip{display:block}
.names{display:flex;margin:.375rem 0 0 2.5rem;height:1.25rem;color:var(--soft);font-size:.75rem}
.names span{flex:1;min-width:0;display:flex;justify-content:center;white-space:nowrap}
@media(max-width:36rem){.names.many span:nth-child(even){visibility:hidden}.tile{padding:.75rem 1.25rem}}
.month{display:flex;flex-wrap:wrap;align-items:baseline;gap:.25rem 1rem;margin-top:1rem}.month h2{font-size:1.25rem;flex:1}
.parts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem;align-items:start}
.parts .card:first-child{grid-row:span 2}
.parts .card,.rows{display:grid;gap:.75rem}.rows{margin:0;padding:0;list-style:none}
.rows li{display:grid;grid-template-columns:1fr auto;gap:.125rem .75rem;font-size:.875rem}
.rows b{font-weight:600;font-variant-numeric:tabular-nums}
.rows i{grid-column:1/-1;height:8px;min-width:4px;background:var(--bar);border-radius:0 4px 4px 0}
#feedback,.notes{display:grid;gap:1rem}.notes{margin:0;padding:0;list-style:none}
.notes li{display:grid;grid-template-columns:1fr auto;gap:.5rem 1rem;align-items:start;border-top:1px solid var(--line);padding-top:1rem}
.notes .text{grid-column:1/-1;white-space:pre-wrap;overflow-wrap:anywhere}.notes .soft{overflow-wrap:anywhere}
summary{cursor:pointer;font-weight:600}
.tables{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:2rem;margin-top:1rem;align-items:start}
table{border-collapse:collapse;width:100%;font-size:.875rem}
caption{text-align:left;font-weight:600;padding-bottom:.25rem}
th,td{text-align:left;padding:.25rem 0;border-bottom:1px solid var(--line)}
th:last-child,td:last-child{text-align:right;font-variant-numeric:tabular-nums}
`;

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} | Interop Viewer</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${STYLE}</style></head>
<body>${body}</body></html>`;
}

const icon = (size: number) => `<img src="/icon.svg" alt="" width="${size}" height="${size}">`;

export function loginPage(problem?: 'wrong' | 'unset' | 'often'): string {
  const form = `<form method="post" action="${VISITS_PAGE}">
<label>Wachtwoord<input type="password" name="password" autocomplete="current-password" required autofocus${problem ? ' aria-invalid="true" aria-describedby="problem"' : ''}></label>
${problem ? `<p class="bad" id="problem" role="alert">${problem === 'often' ? 'Te veel pogingen. Probeer het over een minuut opnieuw.' : 'Dit wachtwoord klopt niet.'}</p>` : ''}
<button class="main">Inloggen</button></form>`;
  const unset = `<p class="bad" role="alert">Er is nog geen wachtwoord ingesteld. Voeg in Cloudflare het secret <code>VISITS_PASSWORD</code> toe.</p>`;
  return page(
    'Inloggen',
    `<main class="login"><div class="card">${icon(48)}<div><h1>Bezoekers</h1><p class="soft">Alleen voor de beheerder</p></div>${problem === 'unset' ? unset : form}</div><a class="soft" href="/">Naar Interop Viewer</a></main>`,
  );
}

const nl = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('nl-NL', { ...options, timeZone: 'UTC' });
  return (period: string) => f.format(new Date(period.length === 7 ? `${period}-01` : period));
};
const dayLong = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dayShort = format({ day: 'numeric', month: 'short' });
const monthLong = format({ month: 'long', year: 'numeric' });
const monthShort = format({ month: 'short' });

/** The last `n` days or months up to and including `now`, oldest first. */
export function lastPeriods(unit: 'day' | 'month', n: number, now: Date): string[] {
  return Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i;
    const [y, m, d] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
    const date = unit === 'day' ? Date.UTC(y, m, d - back) : Date.UTC(y, m - back, 1);
    return new Date(date).toISOString().slice(0, unit === 'day' ? 10 : 7);
  });
}

/** Round axis: at most four steps of 1, 2 or 5 times a power of ten. */
export function axis(max: number): number[] {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max / 4)));
  const step = [1, 2, 5, 10].map((f) => f * power).find((s) => s * 4 >= max)!;
  const steps = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: steps + 1 }, (_, i) => i * step);
}

interface Bar {
  /** Short name under the axis; empty to leave it out. */
  name: string;
  long: string;
  /** Undefined before the first count: unknown, not zero. */
  value: number | undefined;
}

const visitors = (n: number) => `${nl.format(n)} ${n === 1 ? 'bezoeker' : 'bezoekers'}`;

function chart(title: string, note: string, bars: Bar[]): string {
  const ticks = axis(Math.max(0, ...bars.map((b) => b.value ?? 0)));
  const top = ticks[ticks.length - 1]!;
  const lines = ticks
    .map(
      (t) =>
        `<div class="tick" style="bottom:${(t / top) * 100}%"><span>${nl.format(t)}</span></div>`,
    )
    .join('');
  const cols = bars
    .map((b, i) => {
      // Keep the tooltip inside the page: near an edge it opens towards the middle.
      const third = Math.floor((i * 3) / bars.length);
      const side = ['col start', 'col', 'col end'][third]!;
      const tip = b.value === undefined ? 'nog niet geteld' : visitors(b.value);
      const bar = b.value ? `<i style="height:${(b.value / top) * 100}%"></i>` : '';
      return `<div class="${side}">${bar}<span class="tip">${b.long}: ${tip}</span></div>`;
    })
    .join('');
  const names = bars.map((b) => `<span>${b.name}</span>`).join('');
  return `<section class="card"><h2>${title}</h2><p class="soft">${note}</p><div role="img" aria-label="${title}. De getallen staan in de tabel onderaan."><div class="plot">${lines}<div class="bars">${cols}</div></div><div class="names${bars.every((b) => b.name) ? ' many' : ''}">${names}</div></div></section>`;
}

const tile = (label: string, value: string, note: string) =>
  `<div class="card tile"><p class="soft">${label}</p><strong>${value}</strong><p class="soft">${note}</p></div>`;

function table(caption: string, rows: Array<[string, number]>): string {
  const body = rows
    .map(([name, n]) => `<tr><td>${name}</td><td>${nl.format(n)}</td></tr>`)
    .join('');
  return `<table><caption>${caption}</caption><thead><tr><th scope="col">Periode</th><th scope="col">Bezoekers</th></tr></thead><tbody>${body}</tbody></table>`;
}

/** Text written by visitors: never as HTML. */
const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function feedbackList(feedback: StoredFeedback[]): string {
  const items = feedback.map((f) => {
    const from = f.contact
      ? ` · <a href="mailto:${esc(encodeURIComponent(f.contact))}">${esc(f.contact)}</a>`
      : '';
    return `<li><p class="soft">${dayLong(f.day)}${from}</p><form method="post" action="${VISITS_PAGE}"><button name="delete" value="${f.id}">Verwijderen</button></form><p class="text">${esc(f.message)}</p></li>`;
  });
  const list = items.length
    ? `<ul class="notes">${items.join('')}</ul>`
    : '<p class="soft">Nog geen feedback.</p>';
  return `<section class="card" id="feedback"><h2>Feedback${items.length ? ` (${items.length})` : ''}</h2>${list}</section>`;
}

const countries = new Intl.DisplayNames('nl', { type: 'region' });

/** Bars from high to low, each with its number; with `whole` also the share of it. */
function parts(title: string, note: string, rows: Array<[string, number]>, whole?: number): string {
  const sorted = rows.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const top = sorted[0]?.[1] ?? 1;
  const items = sorted.map(([name, n]) => {
    const share = whole ? ` (${Math.round((n / whole) * 100)}%)` : '';
    return `<li><span>${name}</span><span><b>${nl.format(n)}</b>${share}</span><i style="width:${(n / top) * 100}%"></i></li>`;
  });
  const list = items.length
    ? `<ul class="rows">${items.join('')}</ul>`
    : '<p class="soft">Nog geen gegevens.</p>';
  return `<section class="card"><div><h3>${title}</h3><p class="soft">${note}</p></div>${list}</section>`;
}

/** What is known about the visitors of one month. */
function monthDetails(tags: Totals['tags'], month: string, months: string[], total: number) {
  const n = new Map(tags.filter((t) => t.month === month).map((t) => [t.tag, t.visitors]));
  const split = (title: string, names: Record<string, string>) => {
    const rows = Object.entries(names).map(([tag, name]): [string, number] => [
      name,
      n.get(tag) ?? 0,
    ]);
    const sum = rows.reduce((a, [, x]) => a + x, 0);
    return parts(title, `Bekend van ${nl.format(sum)} van de ${visitors(total)}`, rows, sum);
  };
  const country = Object.fromEntries(
    [...n.keys()]
      .filter((t) => t.startsWith('country-'))
      .map((t) => [t, countries.of(t.slice(8)) ?? t.slice(8)]),
  );
  const at = months.indexOf(month);
  const go = (to: string | undefined, text: string) =>
    to ? `<a href="${VISITS_PAGE}?maand=${to}#maand">${text} ${monthLong(to)}</a>` : '';
  return `<div class="month" id="maand"><h2>Bezoekers in ${monthLong(month)}</h2>${go(months[at + 1], 'Naar')}${go(months[at - 1], 'Naar')}</div>
<div class="parts">${parts(
    'Gebruikte functies',
    'Aantal browsers per functie. Wordt pas bij een volgend bezoek op een andere dag gemeld, dus wie één keer komt, ontbreekt hier.',
    FEATURES.map((f) => [FEATURE_NAMES[f], n.get(f) ?? 0]),
  )}${split('Nieuw of terugkerend', { new: 'Nieuw', returning: 'Terugkerend' })}${split('Land', country)}${split('Apparaat', { computer: 'Computer', touch: 'Telefoon of tablet' })}${split('Taal van de site', { nl: 'Nederlands', en: 'Engels' })}</div>`;
}

/** `chosen`: the month to show details of, from the address; the current month by default. */
export function visitsPage(
  { counts, tags, feedback }: Totals,
  now: Date,
  chosen: string | null,
): string {
  const byPeriod = new Map(counts.map((c) => [c.period, c.visitors]));
  const first = counts
    .map((c) => c.period)
    .filter((p) => p.length === 10)
    .sort()[0];
  // No row means nobody came, but only from the first counted day or month on.
  const value = (period: string) =>
    byPeriod.get(period) ?? (first && period >= first.slice(0, period.length) ? 0 : undefined);
  const known = (period: string) => {
    const n = value(period);
    return n === undefined ? 'nog niet geteld' : nl.format(n);
  };

  const days = lastPeriods('day', 31, now);
  const months = lastPeriods('month', 12, now);
  const [today, yesterday] = [days[30]!, days[29]!];
  const [month, lastMonth] = [months[11]!, months[10]!];

  // Newest first; only months that exist can be chosen.
  const counted = [
    ...new Set([month, ...counts.map((c) => c.period).filter((p) => p.length === 7)]),
  ].sort((a, b) => (a < b ? 1 : -1));
  const shown = counted.find((m) => m === chosen) ?? month;

  // Today is not over yet, so it does not belong in the average.
  const full = days
    .slice(0, -1)
    .map(value)
    .filter((n) => n !== undefined);
  const average = full.length ? nl.format(full.reduce((a, b) => a + b, 0) / full.length) : '–';
  const over = full.length === 1 ? 'Over 1 hele dag' : `Over ${full.length} hele dagen`;

  const list = (length: number, name: (p: string) => string, max: number) =>
    counts
      .filter((c) => c.period.length === length)
      .sort((a, b) => (a.period < b.period ? 1 : -1))
      .slice(0, max)
      .map((c): [string, number] => [name(c.period), c.visitors]);

  return page(
    'Bezoekers',
    `<main class="stats"><header>${icon(40)}<div><h1>Bezoekers</h1><p class="soft">Unieke browsers op <a href="/">Interop Viewer</a></p></div><form method="post" action="${VISITS_PAGE}"><button name="logout" value="1">Uitloggen</button></form></header>
<div class="tiles">${tile('Vandaag', nl.format(value(today) ?? 0), `Gisteren: ${known(yesterday)}`)}${tile('Deze maand', nl.format(value(month) ?? 0), `Vorige maand: ${known(lastMonth)}`)}${tile('Gemiddeld per dag', average, full.length ? over : 'Vanaf morgen bekend')}</div>
${feedbackList(feedback)}
${chart(
  'Per dag',
  'Laatste 31 dagen; vandaag loopt nog',
  days.map((d, i) => ({ name: i % 5 === 0 ? dayShort(d) : '', long: dayLong(d), value: value(d) })),
)}
${chart(
  'Per maand',
  'Laatste 12 maanden; deze maand loopt nog',
  months.map((m) => ({ name: monthShort(m), long: monthLong(m), value: value(m) })),
)}
${monthDetails(tags, shown, counted, value(shown) ?? 0)}
<details class="card"><summary>Alle cijfers</summary><div class="tables">${table('Per maand', list(7, monthLong, 1200))}${table('Per dag (laatste 90)', list(10, dayLong, 90))}</div></details>
<p class="soft">Een browser telt één keer per dag en één keer per maand mee. Een maand is dus geen optelsom van de dagen. Dagen lopen van 0:00 tot 24:00 uur UTC. Alleen losse totalen worden bewaard: welk land bij welke functie hoort, is niet te zien.</p></main>`,
  );
}
