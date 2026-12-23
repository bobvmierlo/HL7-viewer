import { beforeAll, describe, expect, it } from 'vitest';
import { preloadAll, type Reference } from '@hl7-viewer/hl7v2-defs';
import { loadDicomDictionary } from '@hl7-viewer/dicom';
import { loadFhirDefinitions } from '@hl7-viewer/fhir';
import type { DocDefinitions } from './docReference';
import { buildPages, fileFor, fill, sitemap, translator, type Page } from './prerender';
import { canonicalVersion, refRouteOf } from './referenceModel';
import nl from './locales/nl.json';
import en from './locales/en.json';

const TEMPLATE = `<!doctype html>
<html lang="nl">
  <head>
    <!-- seo:head --><title>x</title><!-- /seo:head -->
    <script type="module" src="/assets/index.js"></script>
  </head>
  <body><div id="root"><!-- seo:body --></div></body>
</html>`;

let reference: Reference;
let docs: DocDefinitions;
let pages: Page[];
const byPath = (file: string) => pages.find((p) => p.file === file)!.html;

beforeAll(async () => {
  reference = await preloadAll();
  docs = { fhir: await loadFhirDefinitions(), dicom: await loadDicomDictionary() };
  pages = buildPages(reference, docs, TEMPLATE, '9.9.9');
});

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('prerender', () => {
  it('has the same translation keys in both languages', () => {
    expect(keys(en).sort()).toEqual(keys(nl).sort());
  });

  it('maps addresses to files the way Cloudflare serves them', () => {
    expect(fileFor({ lang: 'nl' })).toBe('index.html');
    expect(fileFor({ lang: 'en' })).toBe('en/index.html');
    expect(fileFor({ lang: 'nl', ref: {} })).toBe('naslag.html');
    expect(fileFor({ lang: 'en', ref: { kind: 'segment', id: 'PID' } })).toBe(
      'en/reference/segment/PID.html',
    );
  });

  it('writes a page for every definition in both languages', () => {
    const files = new Set(pages.map((p) => p.file));
    expect(files.size).toBe(pages.length);
    for (const file of [
      'index.html',
      'en/index.html',
      'naslag.html',
      'naslag/segment.html',
      'naslag/segment/PID.html',
      'en/reference/segment/PID.html',
      'naslag/bericht/ADT_A04.html',
      'naslag/datatype/CX.html',
      'naslag/tabel/0001.html',
      // Only in newer versions, and only in the Dutch profile.
      'naslag/segment/PRT.html',
      'naslag/segment/ZCO.html',
    ]) {
      expect(files, file).toContain(file);
    }
  });

  it('writes the FHIR and DICOM reference, with links that all have a page', () => {
    const patient = byPath('naslag/fhir/resource/Patient.html');
    expect(patient).toContain('<title>FHIR Patient: elementen en datatypes (R4)');
    expect(patient).toContain('<tr id="Patient.contact.name">');
    expect(patient).toContain('href="/naslag/fhir/datatype/HumanName"');
    expect(patient).toContain('href="/naslag/fhir/codelijst/administrative-gender"');
    expect(byPath('en/reference/fhir/code-list/administrative-gender.html')).toContain(
      'href="/en/reference/fhir/resource/Patient"',
    );
    expect(byPath('naslag/dicom.html')).toContain('(0010,0010)');
    expect(byPath('en/reference/dicom/uid.html')).toContain('CT Image Storage');
    const files = new Set(pages.map((p) => p.file));
    const missing = new Set<string>();
    for (const p of pages) {
      if (!p.route.doc) continue;
      for (const [, href] of p.html.matchAll(/href="(\/(?:naslag|en\/reference)[^"#?]*)/g)) {
        if (!files.has(`${href!.slice(1)}.html`)) missing.add(href!);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('gives a definition page its own head, content and links', () => {
    const html = byPath('naslag/segment/PID.html');
    expect(html).toContain('<html lang="nl">');
    expect(html).toContain('<title>HL7 PID-segment: Patient Identification');
    expect(html).toContain(
      '<link rel="canonical" href="https://interopviewer.nl/naslag/segment/PID" />',
    );
    expect(html).toContain(
      'hreflang="en" href="https://interopviewer.nl/en/reference/segment/PID"',
    );
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('<tr id="PID-3">');
    expect(html).toContain('href="/naslag/datatype/CX"');
    expect(html).toContain('href="/naslag/tabel/0001"');
    expect(html).toContain('href="/naslag/bericht/ADT_A01"');
    // The app bundle stays, so the page becomes interactive.
    expect(html).toContain('<script type="module" src="/assets/index.js"></script>');
  });

  it('shows a definition in the version its address stands for', () => {
    const html = byPath('en/reference/segment/PRT.html');
    const version = canonicalVersion(
      reference.versions,
      reference.tables,
      'segment',
      'PRT',
      '2.5.1',
    );
    expect(version).not.toBe('2.5.1');
    expect(html).toContain(`HL7 v${version}`);
    // And the app writes no version into that address either.
    expect(refRouteOf({ version, kind: 'segment', id: 'PRT' }, reference, '2.5.1')).toEqual({
      kind: 'segment',
      id: 'PRT',
    });
    expect(refRouteOf({ version: '2.4', kind: 'segment', id: 'PID' }, reference, '2.5.1')).toEqual({
      kind: 'segment',
      id: 'PID',
      version: '2.4',
    });
  });

  it('marks definitions of the Dutch profile', () => {
    expect(byPath('naslag/segment/ZCO.html')).toContain('Toegevoegd door het profiel');
    expect(byPath('en/reference/segment/ZCO.html')).toContain('Added by the profile');
  });

  it('puts the about text and the app data on the home pages', () => {
    const home = byPath('en/index.html');
    expect(home).toContain('<html lang="en">');
    expect(home).toContain(translator('en')('about.heading'));
    expect(home).toContain('"@type":"WebApplication"');
    expect(home).toContain('href="/en/reference"');
  });

  it('escapes JSON-LD and text', () => {
    for (const p of pages.slice(0, 50)) {
      const ld = [...p.html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)];
      for (const [, json] of ld) expect(() => JSON.parse(json!)).not.toThrow();
    }
  });

  it('lists every indexable page with its alternates in the sitemap', () => {
    const xml = sitemap(pages);
    expect(xml.match(/<url>/g)).toHaveLength(pages.filter((p) => p.index).length);
    expect(xml).toContain('<loc>https://interopviewer.nl/naslag/tabel/0203</loc>');
  });

  it('keeps definitions of the Dutch profile out of search engines', () => {
    const zco = pages.find((p) => p.file === 'naslag/segment/ZCO.html')!;
    expect(zco.index).toBe(false);
    expect(zco.html).toContain('<meta name="robots" content="noindex" />');
    expect(zco.html).toContain('ZCO');
    expect(byPath('naslag/segment/PID.html')).not.toContain('noindex');
    expect(sitemap(pages)).not.toContain('/segment/ZCO');
    expect(byPath('naslag/segment.html')).not.toContain('/naslag/segment/ZCO');
    expect(byPath('naslag/segment.html')).toContain('/naslag/segment/PID');
  });

  it('links only to pages that exist', () => {
    const paths = new Set(
      pages.map((p) => `/${p.file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')}`),
    );
    const broken = new Set<string>();
    for (const page of pages) {
      for (const [, href] of page.html.matchAll(/href="(\/[^"#?]*)/g)) {
        if (!paths.has(href!) && !/\.\w+$/.test(href!)) broken.add(href!);
      }
    }
    expect([...broken]).toEqual([]);
    expect(byPath('naslag/bericht/QVR_Q17.html')).toContain(
      '<span class="font-mono">anyHL7Segment</span>',
    );
  });

  it('refuses a template without markers', () => {
    expect(() => fill('<html lang="nl"></html>', 'nl', '', '')).toThrow(/markers/);
  });
});
