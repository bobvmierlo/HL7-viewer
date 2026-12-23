import { useEffect, useRef } from 'react';
import { EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  hoverTooltip,
  keymap,
  lineNumbers,
  placeholder as placeholderExt,
  type DecorationSet,
  type Tooltip,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import type { Diagnostic, Severity } from '@hl7-viewer/core';
import type { ParseResult } from '@hl7-viewer/hl7v2-parser';
import type { EdiParseResult } from '@hl7-viewer/edifact';

export interface HoverInfo {
  path: string;
  name: string;
  value?: string;
  meaning?: string;
  /** Translated findings at this position. */
  problems?: Array<{ severity: Severity; text: string }>;
}

/** JSON and XML are coloured by their notation alone. */
export interface MarkupSyntax {
  markup: 'json' | 'xml';
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  result: ParseResult | EdiParseResult | MarkupSyntax | null;
  /** Findings to underline; only those with a range are shown. */
  diagnostics: Diagnostic[];
  /** Range of the node selected in the tree/grid/search, highlighted and scrolled into view. */
  highlight: { start: number; end: number; scroll: boolean } | undefined;
  onCursor: (pos: number) => void;
  hoverAt: (pos: number) => HoverInfo | undefined;
  placeholder: string;
  label: string;
  /** data-testid of the editable content (default `hl7-input`). */
  testId?: string;
}

const MAX_DECORATED = 2_000_000; // characters; beyond this only the first part is coloured

const mark = (cls: string) => Decoration.mark({ class: cls });
const SEG = mark('cm-hl7-seg');
const FS = mark('cm-hl7-fs');
const RS = mark('cm-hl7-rs');
const CS = mark('cm-hl7-cs');
const SS = mark('cm-hl7-ss');
const ESC = mark('cm-hl7-esc');
const SELECTED = mark('cm-hl7-selected');
const DIAG: Record<Severity, Decoration> = {
  error: mark('cm-hl7-diag-error'),
  warning: mark('cm-hl7-diag-warning'),
  info: mark('cm-hl7-diag-info'),
};
const MAX_DIAGNOSTIC_MARKS = 5000;

function buildDiagnosticMarks(diagnostics: Diagnostic[], length: number): DecorationSet {
  const ranges = diagnostics
    .filter(
      (d) => d.start !== undefined && d.end !== undefined && d.end > d.start && d.end <= length,
    )
    .slice(0, MAX_DIAGNOSTIC_MARKS)
    .map((d) => DIAG[d.severity].range(d.start!, d.end!));
  return Decoration.set(ranges, true);
}

const setDiagnostics = StateEffect.define<DecorationSet>();
const diagnosticsField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (deco, tr) => {
    for (const e of tr.effects) if (e.is(setDiagnostics)) return e.value;
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Syntax colouring from the parse result: exact positions, whatever the delimiters are. */
/** EDIFACT: tag, element and component separators, release characters and the UNA string. */
function buildEdiDecorations(result: EdiParseResult, doc: string): DecorationSet {
  const ranges: Array<[number, number, Decoration]> = [];
  for (const ic of result.interchanges) if (ic.una) ranges.push([ic.una.start, ic.una.end, SEG]);
  for (const seg of result.segments) {
    if (seg.start > MAX_DECORATED) break;
    ranges.push([seg.tagSpan.start, seg.tagSpan.end, SEG]);
    for (const el of seg.elements) {
      ranges.push([el.start - 1, el.start, FS]);
      el.repetitions.forEach((r, ri) => {
        if (ri > 0) ranges.push([r.start - 1, r.start, RS]);
        r.components.forEach((c, ci) => {
          if (ci > 0) ranges.push([c.start - 1, c.start, CS]);
        });
      });
    }
    if (doc[seg.end] === result.delimiters.segment) ranges.push([seg.end, seg.end + 1, SS]);
  }
  const rel = result.delimiters.release;
  if (rel) {
    const e = rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const m of doc.slice(0, MAX_DECORATED).matchAll(new RegExp(`${e}[\\s\\S]`, 'g'))) {
      ranges.push([m.index, m.index + 2, ESC]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const builder = new RangeSetBuilder<Decoration>();
  let last = -1;
  for (const [from, to, deco] of ranges) {
    // Release sequences overlap separators they escape: keep the first range.
    if (from < last) continue;
    if (from >= 0 && from < to && to <= doc.length) {
      builder.add(from, to, deco);
      last = to;
    }
  }
  return builder.finish();
}

const MAX_MARKUP = 400_000; // characters: JSON and XML have far more marks than HL7 v2

/** Property names and other values (JSON); tags, attribute names, entities and comments (XML). */
function buildMarkupDecorations(syntax: 'json' | 'xml', doc: string): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const text = doc.slice(0, MAX_MARKUP);
  if (syntax === 'json') {
    const re = /("(?:[^"\\\n]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\b\d[\d.eE+-]*/g;
    for (const m of text.matchAll(re)) {
      if (m[1] && !m[2]) continue;
      builder.add(m.index, m.index + (m[1] ?? m[0]).length, m[1] ? SEG : CS);
    }
    return builder.finish();
  }
  const re = /<!--[\s\S]*?-->|<[/?]?[\w:.-]+|[\w:.-]+(?=\s*=\s*["'])|&[#\w]+;|"[^"<]*"|'[^'<]*'/g;
  for (const m of text.matchAll(re)) {
    const c = m[0][0];
    if (c === '"' || c === "'") continue; // skipped, so that nothing inside a value is coloured
    const deco = m[0].startsWith('<!--') || c === '&' ? ESC : c === '<' ? SEG : CS;
    builder.add(m.index, m.index + m[0].length, deco);
  }
  return builder.finish();
}

function buildDecorations(result: Props['result'], doc: string): DecorationSet {
  if (!result) return Decoration.none;
  if ('markup' in result) return buildMarkupDecorations(result.markup, doc);
  if ('delimiters' in result) return buildEdiDecorations(result, doc);
  const ranges: Array<[number, number, Decoration]> = [];
  const segments = [...result.batchSegments, ...result.messages.flatMap((m) => m.segments)];

  for (const seg of segments) {
    if (seg.start > MAX_DECORATED) break;
    ranges.push([seg.start, seg.start + Math.min(3, seg.id.length), SEG]);
    const isHeader =
      seg.fields[0]?.position === 1 &&
      seg.fields[0].raw.length === 1 &&
      seg.fields[0].start === seg.start + 3;
    for (const f of seg.fields) {
      if (isHeader && f.position === 1) {
        ranges.push([f.start, f.end, FS]); // MSH-1 is the field separator itself
        continue;
      }
      if (!(isHeader && f.position === 2)) ranges.push([f.start - 1, f.start, FS]);
      if (isHeader && f.position === 2) continue;
      f.repetitions.forEach((r, ri) => {
        if (ri > 0) ranges.push([r.start - 1, r.start, RS]);
        r.components.forEach((c, ci) => {
          if (ci > 0) ranges.push([c.start - 1, c.start, CS]);
          c.subcomponents.forEach((s, si) => {
            if (si > 0) ranges.push([s.start - 1, s.start, SS]);
          });
        });
      });
    }
  }
  // Escape sequences such as \F\ or \X0D\ (escape character from MSH-2, usually "\").
  const esc = result.messages[0]?.encoding.escape;
  if (esc) {
    const e = esc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`${e}[^${e}\\r\\n]{1,20}${e}`, 'g');
    for (const m of doc.slice(0, MAX_DECORATED).matchAll(re)) {
      ranges.push([m.index, m.index + m[0].length, ESC]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const builder = new RangeSetBuilder<Decoration>();
  for (const [from, to, deco] of ranges) {
    if (from >= 0 && from < to && to <= doc.length) builder.add(from, to, deco);
  }
  return builder.finish();
}

const setSyntax = StateEffect.define<DecorationSet>();
const syntaxField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (deco, tr) => {
    for (const e of tr.effects) if (e.is(setSyntax)) return e.value;
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const setSelected = StateEffect.define<{ start: number; end: number } | null>();
const selectedField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (deco, tr) => {
    for (const e of tr.effects) {
      if (e.is(setSelected)) {
        const v = e.value;
        return v && v.end > v.start && v.end <= tr.state.doc.length
          ? Decoration.set([SELECTED.range(v.start, v.end)])
          : Decoration.none;
      }
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

/**
 * Styles go through CodeMirror's theme system. Because the editor is mounted in a shadow root,
 * CodeMirror uses constructable stylesheets instead of <style> elements, which a strict CSP
 * (style-src 'self') allows.
 */
const hl7Theme = EditorView.theme({
  '&': {
    height: '14rem',
    border: '1px solid var(--hl7-editor-border)',
    borderRadius: '0.375rem',
    background: 'var(--hl7-editor-bg)',
    color: 'var(--hl7-editor-text)',
    fontSize: '0.875rem',
  },
  '&.cm-focused': { outline: '2px solid var(--color-teal-600)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)' },
  '.cm-gutters': {
    background: 'var(--hl7-editor-bg)',
    color: 'var(--hl7-editor-gutter)',
    border: 'none',
  },
  '.cm-activeLine, .cm-activeLineGutter': { background: 'var(--hl7-active-line)' },
  '.cm-content': { caretColor: 'var(--hl7-editor-text)' },
  '.cm-placeholder': { color: 'var(--hl7-editor-gutter)' },
  '.cm-hl7-seg': { color: 'var(--hl7-seg)', fontWeight: '700' },
  '.cm-hl7-fs': { color: 'var(--hl7-fs)' },
  '.cm-hl7-rs': { color: 'var(--hl7-rs)', fontWeight: '700' },
  '.cm-hl7-cs': { color: 'var(--hl7-cs)', fontWeight: '700' },
  '.cm-hl7-ss': { color: 'var(--hl7-ss)', fontWeight: '700' },
  '.cm-hl7-esc': { color: 'var(--hl7-esc)', fontStyle: 'italic' },
  '.cm-hl7-selected': { background: 'var(--hl7-selected)', borderRadius: '2px' },
  '.cm-hl7-diag-error': { textDecoration: 'underline wavy var(--hl7-diag-error)' },
  '.cm-hl7-diag-warning': { textDecoration: 'underline wavy var(--hl7-diag-warning)' },
  '.cm-hl7-diag-info': { textDecoration: 'underline dotted var(--hl7-diag-info)' },
  '.cm-hl7-tooltip-error': { color: 'var(--hl7-diag-error)' },
  '.cm-hl7-tooltip-warning': { color: 'var(--hl7-diag-warning)' },
  '.cm-hl7-tooltip-info': { color: 'var(--hl7-diag-info)' },
  '.cm-tooltip': {
    background: 'var(--hl7-tooltip-bg)',
    color: 'var(--hl7-editor-text)',
    border: '1px solid var(--hl7-editor-border)',
    borderRadius: '0.25rem',
  },
  '.cm-hl7-tooltip': {
    padding: '0.25rem 0.5rem',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.8125rem',
    maxWidth: '28rem',
  },
  '.cm-hl7-tooltip-meaning': { color: 'var(--hl7-meaning)' },
  '.cm-panels': { background: 'var(--hl7-editor-bg)', color: 'var(--hl7-editor-text)' },
});

/** Plain DOM (no innerHTML): keeps the Trusted Types policy intact. */
function tooltipDom(info: HoverInfo): HTMLElement {
  const root = document.createElement('div');
  root.className = 'cm-hl7-tooltip';
  const head = document.createElement('div');
  const path = document.createElement('strong');
  path.textContent = info.path;
  head.append(path, document.createTextNode(info.name ? ` — ${info.name}` : ''));
  root.append(head);
  if (info.meaning) {
    const m = document.createElement('div');
    m.className = 'cm-hl7-tooltip-meaning';
    m.textContent = `${info.value ?? ''} = ${info.meaning}`;
    root.append(m);
  }
  for (const p of info.problems ?? []) {
    const el = document.createElement('div');
    el.className = `cm-hl7-tooltip-${p.severity}`;
    el.textContent = p.text;
    root.append(el);
  }
  return root;
}

/**
 * Scroll the editor's own scroller so `pos` is visible. CodeMirror's scrollIntoView also scrolls
 * the page, which made a click low in the tree or table jump back up to the editor.
 */
function revealInEditor(view: EditorView, pos: number) {
  const scroller = view.scrollDOM;
  const block = view.lineBlockAt(pos);
  view.requestMeasure({
    read: () => {
      const box = scroller.getBoundingClientRect();
      const gutter =
        (view.dom.querySelector('.cm-gutters') as HTMLElement | null)?.offsetWidth ?? 0;
      // Line position within the scroller's content.
      const top = block.top + view.documentTop - box.top + scroller.scrollTop;
      const coords = view.coordsAtPos(pos);
      return { box, gutter, top, coords };
    },
    write: ({ box, gutter, top, coords }) => {
      const visibleTop = scroller.scrollTop;
      const visibleBottom = visibleTop + scroller.clientHeight;
      if (top < visibleTop || top + block.height > visibleBottom) {
        scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 3);
      }
      if (coords && (coords.left < box.left + gutter || coords.left > box.right - 16)) {
        scroller.scrollLeft += coords.left - box.left - gutter - 32;
      }
    },
  });
}

export function Hl7Editor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // Latest callbacks, read by the (once created) editor extensions.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const el = host.current!;
    const shadow = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    const view = new EditorView({
      parent: shadow,
      root: shadow,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          hl7Theme,
          lineNumbers(),
          highlightActiveLine(),
          history(),
          search({ top: true }),
          highlightSelectionMatches(),
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
          placeholderExt(latest.current.placeholder),
          syntaxField,
          diagnosticsField,
          selectedField,
          // Browser "enhanced spellcheck" and grammar extensions send text to the cloud.
          EditorView.contentAttributes.of({
            spellcheck: 'false',
            autocorrect: 'off',
            autocapitalize: 'off',
            autocomplete: 'off',
            'data-gramm': 'false',
            'data-enable-grammarly': 'false',
            'data-testid': latest.current.testId ?? 'hl7-input',
            'aria-label': latest.current.label,
          }),
          hoverTooltip((_view, pos): Tooltip | null => {
            const info = latest.current.hoverAt(pos);
            return info ? { pos, above: true, create: () => ({ dom: tooltipDom(info) }) } : null;
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) {
              // Not for a change that came from outside (an edit in the tree, anonymising): that
              // would count as new input and lose the selection.
              const text = u.state.doc.toString();
              if (text !== latest.current.value) latest.current.onChange(text);
            }
            if (u.selectionSet && u.transactions.some((t) => t.isUserEvent('select'))) {
              latest.current.onCursor(u.state.selection.main.head);
            }
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => view.destroy();
  }, []);

  // External value changes (example, clear).
  useEffect(() => {
    const view = viewRef.current;
    const current = view?.state.doc.toString();
    if (view && current !== undefined && current !== props.value) {
      // Replace only the part that changed (an edit or anonymisation), so undo and the
      // cursor position keep working.
      const next = props.value;
      let from = 0;
      while (from < current.length && from < next.length && current[from] === next[from]) from++;
      let endA = current.length;
      let endB = next.length;
      while (endA > from && endB > from && current[endA - 1] === next[endB - 1]) {
        endA--;
        endB--;
      }
      view.dispatch({ changes: { from, to: endA, insert: next.slice(from, endB) } });
    }
  }, [props.value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setSyntax.of(buildDecorations(props.result, view.state.doc.toString())),
    });
  }, [props.result]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setDiagnostics.of(buildDiagnosticMarks(props.diagnostics, view.state.doc.length)),
    });
  }, [props.diagnostics]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const h = props.highlight;
    view.dispatch({ effects: setSelected.of(h ?? null) });
    if (h?.scroll && h.start <= view.state.doc.length) revealInEditor(view, h.start);
  }, [props.highlight]);

  return <div ref={host} className="block resize-y" data-testid="hl7-editor" />;
}
