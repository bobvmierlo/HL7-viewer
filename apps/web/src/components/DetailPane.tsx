import { useTranslation } from 'react-i18next';
import type { Tables, VersionDefinitions } from '@hl7-viewer/hl7v2-defs';
import type { Diagnostic } from '@hl7-viewer/core';
import type { TreeNode } from '../model';
import { diagnosticText, SEVERITY_TEXT } from '../diagnostics';

interface Props {
  node: TreeNode | undefined;
  defs: VersionDefinitions;
  tables: Tables;
  /** Findings for exactly this node. */
  diagnostics: Diagnostic[];
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-medium text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}

export function DetailPane({ node, defs, tables, diagnostics }: Props) {
  const { t } = useTranslation();
  if (!node) return <p className="text-sm text-slate-500">{t('detail.hint')}</p>;

  const def = node.def;
  const dtDef = node.dt ? defs.datatypes[node.dt] : undefined;
  const table = def?.table ? tables[def.table] : undefined;
  const isLeaf = node.children.length === 0;
  const repeat =
    def && node.kind === 'field'
      ? def.max === -1
        ? t('detail.repeatUnbounded')
        : def.max && def.max > 1
          ? t('detail.repeatMax', { count: def.max })
          : t('detail.repeatOnce')
      : undefined;

  return (
    <div className="space-y-3 text-sm" data-testid="detail">
      <div>
        <p className="text-xs tracking-wide text-slate-500 uppercase">
          {t(`detail.kind.${node.kind}`)}
        </p>
        <p className="font-mono text-lg font-bold" data-testid="detail-path">
          {node.path}
        </p>
        <p className="font-semibold" data-testid="detail-name">
          {node.name || '—'}
        </p>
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

      {node.kind === 'segment' && !node.segmentDesc && !node.label.startsWith('Z') && (
        <p className="text-amber-700">{t('detail.segmentUnknown', { version: defs.version })}</p>
      )}
      {node.undefinedInStandard && <p className="text-amber-700">{t('detail.undefined')}</p>}

      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {node.kind === 'segment' && <Row label={t('detail.fields')}>{node.children.length}</Row>}
        {node.dt && (
          <Row label={t('detail.datatype')}>
            <span className="font-mono">{node.dt}</span>
            {dtDef?.desc && <span> — {dtDef.desc}</span>}
            {def?.dt === 'varies' && node.dt !== 'varies' && (
              <span className="text-slate-500"> (OBX-2)</span>
            )}
          </Row>
        )}
        {def?.opt && (
          <Row label={t('detail.optionality')}>
            {t(`detail.opt.${def.opt}`, { defaultValue: def.opt })}
          </Row>
        )}
        {repeat && <Row label={t('detail.repeat')}>{repeat}</Row>}
        {def?.len !== undefined && <Row label={t('detail.length')}>{def.len}</Row>}
        {def?.confLen !== undefined && <Row label={t('detail.confLength')}>{def.confLen}</Row>}
        {def?.table && (
          <Row label={t('detail.table')}>
            <span className="font-mono">{def.table}</span>
            {table?.desc && <span> — {table.desc}</span>}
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

      {isLeaf && table && node.raw !== '' && !node.meaning && (
        <p className="text-amber-700">{t('detail.unknownCode', { table: def?.table })}</p>
      )}

      {table && Object.keys(table.values).length > 0 && (
        <details open={isLeaf} className="rounded border border-slate-200 dark:border-slate-700">
          <summary className="cursor-pointer px-2 py-1 font-medium">
            {t('detail.tableValues', { table: def?.table })} ({Object.keys(table.values).length})
          </summary>
          <table className="w-full text-left text-xs" data-testid="table-values">
            <tbody>
              {Object.entries(table.values).map(([code, desc]) => (
                <tr
                  key={code}
                  className={
                    code === node.raw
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
