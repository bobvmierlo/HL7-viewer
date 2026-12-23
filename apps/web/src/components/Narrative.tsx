import type { ReactNode } from 'react';
import type { XmlElement } from '@hl7-viewer/markup';

const cell = 'border border-slate-300 px-2 py-0.5 text-left align-top dark:border-slate-700';

const STYLES: Record<string, string> = {
  bold: 'font-bold',
  italics: 'italic',
  underline: 'underline',
};

const span = (el: XmlElement, name: string) => {
  const n = Number(el.attributes.find((a) => a.name.toLowerCase() === name)?.value);
  return n > 1 && n < 100 ? n : undefined;
};

const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'list', 'colgroup']);

/**
 * Text for people from a CDA section or a FHIR narrative, built from a fixed set of elements:
 * nothing from the message becomes HTML, and links and images are never followed or loaded.
 */
export function Narrative({ el }: { el: XmlElement }): ReactNode {
  const children = el.children.map((c, i) => {
    if (c.kind === 'element') return <Narrative key={i} el={c} />;
    return NO_TEXT.has(el.name) && !c.value.trim() ? null : c.value;
  });
  switch (el.name) {
    case 'paragraph':
    case 'p':
      return <p>{children}</p>;
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return <p className="font-bold">{children}</p>;
    case 'list':
    case 'ul':
    case 'ol': {
      const ordered =
        el.name === 'ol' ||
        el.attributes.some((a) => a.name === 'listType' && a.value === 'ordered');
      return ordered ? (
        <ol className="list-decimal pl-5">{children}</ol>
      ) : (
        <ul className="list-disc pl-5">{children}</ul>
      );
    }
    case 'item':
    case 'li':
      return <li>{children}</li>;
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="border-collapse">{children}</table>
        </div>
      );
    case 'thead':
      return <thead>{children}</thead>;
    case 'tbody':
      return <tbody>{children}</tbody>;
    case 'tfoot':
      return <tfoot>{children}</tfoot>;
    case 'tr':
      return <tr>{children}</tr>;
    case 'th':
      return (
        <th
          className={`${cell} font-semibold`}
          colSpan={span(el, 'colspan')}
          rowSpan={span(el, 'rowspan')}
        >
          {children}
        </th>
      );
    case 'td':
      return (
        <td className={cell} colSpan={span(el, 'colspan')} rowSpan={span(el, 'rowspan')}>
          {children}
        </td>
      );
    case 'b':
    case 'strong':
      return <strong>{children}</strong>;
    case 'i':
    case 'em':
      return <em>{children}</em>;
    case 'sub':
      return <sub>{children}</sub>;
    case 'sup':
      return <sup>{children}</sup>;
    case 'br':
      return <br />;
    case 'hr':
      return <hr className="border-slate-300 dark:border-slate-700" />;
    case 'pre':
      return <pre className="overflow-x-auto font-mono text-xs">{children}</pre>;
    case 'div':
      return <div className="space-y-1">{children}</div>;
    case 'content': {
      const codes = el.attributes.find((a) => a.name === 'styleCode')?.value.toLowerCase() ?? '';
      const styles = codes.split(/\s+/).map((c) => (Object.hasOwn(STYLES, c) ? STYLES[c] : ''));
      return <span className={styles.filter(Boolean).join(' ')}>{children}</span>;
    }
    case 'col':
    case 'colgroup':
    case 'style':
    case 'script':
      return null;
    case 'img':
    case 'renderMultiMedia':
      return <span>[{el.attributes.find((a) => a.name === 'alt')?.value || '…'}]</span>;
    default:
      return <>{children}</>;
  }
}
