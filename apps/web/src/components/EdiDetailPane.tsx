import { useTranslation } from 'react-i18next';
import type { Diagnostic } from '@hl7-viewer/core';
import type { TreeNode } from '../model';
import { diagnosticText, SEVERITY_TEXT } from '../diagnostics';
import { CopyButton } from './CopyButton';
import { EditBox, Row } from './DetailPane';

interface Props {
  node: TreeNode | undefined;
  /** Findings for exactly this node. */
  diagnostics: Diagnostic[];
  /** Whether the message has a definition (otherwise names and checks are missing). */
  known: boolean;
  onEdit: (node: TreeNode, value: string) => void;
}

export function EdiDetailPane({ node, diagnostics, known, onEdit }: Props) {
  const { t } = useTranslation();
  if (!node) return <p className="text-sm text-slate-500">{t('detail.hint')}</p>;
  const edi = node.edi;
  const isLeaf = node.children.length === 0;
  const editable = node.kind !== 'segment' && isLeaf;
  const codes = edi?.codes ? Object.entries(edi.codes) : [];

  return (
    <div className="space-y-3 text-sm" data-testid="detail">
      <div>
        <p className="text-xs tracking-wide text-slate-500 uppercase">
          {t(`edi.kind.${node.kind}`)}
        </p>
        <p
          className="flex items-center gap-2 font-mono text-lg font-bold"
          data-testid="detail-path"
        >
          {node.path}
          <CopyButton
            text={node.path}
            className="rounded px-1.5 font-sans text-xs font-normal text-teal-700 hover:bg-slate-100 dark:text-teal-400 dark:hover:bg-slate-800"
            label={t('tools.copy')}
          />
        </p>
        <p className="font-semibold" data-testid="detail-name">
          {edi?.id && <span className="mr-2 font-mono text-slate-500">{edi.id}</span>}
          {node.name || '—'}
        </p>
        {edi?.note && (
          <p className="text-slate-600 dark:text-slate-400" data-testid="detail-note">
            {edi.note}
          </p>
        )}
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

      {node.kind === 'segment' && !node.name && known && (
        <p className="text-amber-700">{t('edi.segmentUnknown')}</p>
      )}
      {node.undefinedInStandard && <p className="text-amber-700">{t('edi.undefined')}</p>}

      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {node.kind === 'segment' && <Row label={t('edi.elements')}>{node.children.length}</Row>}
        {node.group && <Row label={t('edi.group')}>{node.group}</Row>}
        {edi?.req && (
          <Row label={t('edi.status')}>
            {t(`edi.req.${edi.req}`)}
            {edi.usage && (
              <span> · {t(`edi.usage.${edi.usage}`, { defaultValue: edi.usage })}</span>
            )}
          </Row>
        )}
        {edi?.format && (
          <Row label={t('edi.format')}>
            <span className="font-mono">{edi.format}</span>
          </Row>
        )}
        {node.kind !== 'segment' && (
          <>
            <Row label={t('detail.raw')}>
              <code
                className="rounded bg-slate-100 px-1 dark:bg-slate-800"
                data-testid="detail-raw"
              >
                {node.raw || '∅'}
              </code>
            </Row>
            {node.value !== node.raw && (
              <Row label={t('detail.value')}>
                <span className="whitespace-pre-wrap">{node.value}</span>
              </Row>
            )}
          </>
        )}
        {node.meaning && (
          <Row label={t('detail.meaning')}>
            <span data-testid="detail-meaning">{node.meaning}</span>
          </Row>
        )}
      </dl>

      {editable && <EditBox key={`${node.path}:${node.raw}`} node={node} onEdit={onEdit} />}

      {codes.length > 0 && (
        <details open={isLeaf} className="rounded border border-slate-200 dark:border-slate-700">
          <summary className="cursor-pointer px-2 py-1 font-medium">
            {t(edi?.openCodes ? 'edi.codesOpen' : 'edi.codes')} ({codes.length})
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
