import { useTranslation } from 'react-i18next';
import type { Diagnostic } from '@hl7-viewer/core';
import type { DocRef } from '../docReference';
import type { TreeNode } from '../model';
import { diagnosticText, SEVERITY_TEXT } from '../diagnostics';
import { CopyButton } from './CopyButton';
import { EditBox, Row } from './DetailPane';
import { smallButton } from './OutputPanel';

interface Props {
  node: TreeNode | undefined;
  /** Findings for exactly this node. */
  diagnostics: Diagnostic[];
  onEdit: (node: TreeNode, value: string) => void;
  /** Go to another node, by path. */
  onGoTo: (path: string) => void;
  /** Open the definition in the reference. */
  onReference: (ref: DocRef) => void;
}

const copyClass =
  'shrink-0 rounded px-1.5 font-sans text-xs font-normal text-teal-700 hover:bg-slate-100 dark:text-teal-400 dark:hover:bg-slate-800';

/** Longer than anyone reads in a pane, such as a document in base64. */
const MAX_SHOWN = 5000;
const short = (s: string) => (s.length > MAX_SHOWN ? `${s.slice(0, MAX_SHOWN)} …` : s);

export function DocDetailPane({ node, diagnostics, onEdit, onGoTo, onReference }: Props) {
  const { t } = useTranslation();
  const doc = node?.doc;
  if (!node || !doc) return <p className="text-sm text-slate-500">{t('doc.hint')}</p>;
  const codes = doc.codes ? Object.entries(doc.codes) : [];
  const leaf = node.kind !== 'segment';

  return (
    <div className="space-y-3 text-sm" data-testid="detail">
      <div>
        <p className="text-lg font-bold" data-testid="detail-name">
          <span className="font-mono">{node.label}</span>
          {node.name && <span className="ml-2 text-base">{node.name}</span>}
        </p>
        <p className="flex items-start gap-2 font-mono text-xs text-slate-500">
          <span className="min-w-0 break-all" data-testid="detail-path">
            {node.path}
          </span>
          <CopyButton text={node.path} className={copyClass} label={t('tools.copy')} />
        </p>
        {doc.desc && <p className="mt-1 text-slate-600 dark:text-slate-400">{doc.desc}</p>}
      </div>

      {diagnostics.length > 0 && (
        <ul className="space-y-1" data-testid="detail-diagnostics">
          {diagnostics.map((d, i) => (
            <li key={i} className={SEVERITY_TEXT[d.severity]}>
              <span className="font-medium">{t(`diagnostics.severity.${d.severity}`)}:</span>{' '}
              {diagnosticText(t, d)}
            </li>
          ))}
        </ul>
      )}

      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1">
        {doc.summary && <Row label={t('doc.row.about')}>{doc.summary}</Row>}
        {doc.rows.map(([key, value]) => (
          <Row key={key} label={t(`doc.row.${key}`)}>
            {value}
          </Row>
        ))}
        {leaf && (
          <Row label={t('doc.row.value')}>
            <code
              className="rounded bg-slate-100 px-1 break-all whitespace-pre-wrap dark:bg-slate-800"
              data-testid="detail-raw"
            >
              {short(node.value) || '∅'}
            </code>
          </Row>
        )}
        {node.meaning && (
          <Row label={t('detail.meaning')}>
            <span data-testid="detail-meaning">{node.meaning}</span>
          </Row>
        )}
      </dl>

      {doc.target && (
        <button
          type="button"
          className={smallButton}
          data-testid="goto-reference"
          onClick={() => onGoTo(doc.target!)}
        >
          {t('doc.goTo')}
        </button>
      )}

      {doc.ref && (
        <button
          type="button"
          className="text-teal-700 underline dark:text-teal-400"
          data-testid="open-reference"
          onClick={() => onReference(doc.ref!)}
        >
          {t('ref.open')}
          {doc.ref.kind === 'tag' ? '' : `: ${doc.ref.id}`}
        </button>
      )}

      {doc.editable && node.value.length <= MAX_SHOWN && (
        <EditBox key={`${node.path}:${node.raw}`} node={node} onEdit={onEdit} />
      )}

      {codes.length > 0 && (
        <details
          open={codes.length <= 30}
          className="rounded border border-slate-200 dark:border-slate-700"
        >
          <summary className="cursor-pointer px-2 py-1 font-medium">
            {t('edi.codes')} ({codes.length})
          </summary>
          <table className="w-full text-left text-xs" data-testid="table-values">
            <tbody>
              {codes.map(([code, desc]) => (
                <tr
                  key={code}
                  className={
                    code === node.value
                      ? 'bg-sky-100 font-semibold dark:bg-sky-900/40'
                      : 'odd:bg-slate-50 dark:odd:bg-slate-900'
                  }
                >
                  <td className="px-2 py-0.5 font-mono">{code}</td>
                  <td className="px-2 py-0.5">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
