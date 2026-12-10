import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cloverleafPath, parsePath, terserPath } from '@hl7-viewer/hl7v2-tools';
import type { Tables, VersionDefinitions } from '@hl7-viewer/hl7v2-defs';
import type { Diagnostic } from '@hl7-viewer/core';
import type { TreeNode } from '../model';
import type { RefTarget } from '../referenceModel';
import { diagnosticText, SEVERITY_TEXT } from '../diagnostics';
import { CopyButton } from './CopyButton';
import { smallButton } from './OutputPanel';

interface Props {
  node: TreeNode | undefined;
  defs: VersionDefinitions;
  tables: Tables;
  /** Findings for exactly this node. */
  diagnostics: Diagnostic[];
  /** Replace the value of a leaf node (the text is escaped by the caller). */
  onEdit: (node: TreeNode, value: string) => void;
  /** Open a definition in the reference browser. */
  onReference?: ((target: RefTarget) => void) | undefined;
}

function PathCopy({ path }: { path: string }) {
  const { t } = useTranslation();
  const parts = parsePath(path);
  if (!parts) return null;
  const kinds: Array<[string, string, string?]> = [
    [t('paths.hl7'), path],
    [t('paths.terser'), terserPath(parts)],
    [t('paths.cloverleaf'), cloverleafPath(parts), t('paths.cloverleafNote')],
  ];
  return (
    <div className="space-y-1" data-testid="path-copy">
      {kinds.map(([label, value, note]) => (
        <div key={label} className="flex items-center gap-2 text-xs">
          <span className="w-24 shrink-0 text-slate-500">{label}</span>
          <code className="min-w-0 flex-1 truncate font-mono" title={note}>
            {value}
          </code>
          <CopyButton
            text={value}
            className="shrink-0 rounded px-1.5 text-teal-700 hover:bg-slate-100 dark:text-teal-400 dark:hover:bg-slate-800"
            label={t('tools.copy')}
          />
        </div>
      ))}
    </div>
  );
}

export function EditBox({ node, onEdit }: { node: TreeNode; onEdit: Props['onEdit'] }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(node.value);
  return (
    <form
      className="space-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        onEdit(node, value);
      }}
    >
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
        {t('edit.title')}
        <div className="mt-1 flex gap-2">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            data-testid="edit-value"
            className="min-w-0 flex-1 rounded border border-slate-300 bg-transparent px-2 py-0.5 font-mono text-sm dark:border-slate-700"
          />
          <button
            type="submit"
            className={smallButton}
            disabled={value === node.value}
            data-testid="edit-apply"
          >
            {t('edit.apply')}
          </button>
        </div>
      </label>
      <p className="text-xs text-slate-500">{t('edit.hint')}</p>
    </form>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-medium text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}

function RefLink({
  target,
  onReference,
  children,
}: {
  target: RefTarget;
  onReference: Props['onReference'];
  children: React.ReactNode;
}) {
  if (!onReference) return <span className="font-mono">{children}</span>;
  return (
    <button
      type="button"
      className="font-mono text-teal-700 hover:underline dark:text-teal-400"
      onClick={() => onReference(target)}
      data-testid={`detail-ref-${target.kind}`}
    >
      {children}
    </button>
  );
}

export function DetailPane({ node, defs, tables, diagnostics, onEdit, onReference }: Props) {
  const { t } = useTranslation();
  if (!node) return <p className="text-sm text-slate-500">{t('detail.hint')}</p>;

  const def = node.def;
  const dtDef = node.dt ? defs.datatypes[node.dt] : undefined;
  const table = def?.table ? tables[def.table] : undefined;
  const isLeaf = node.children.length === 0;
  const segmentId = /^([A-Z0-9]{3})/.exec(node.path)?.[1];
  const literal = /^MSH-[12]$/.test(node.path);
  const editable = node.kind !== 'segment' && isLeaf && !literal;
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
        {segmentId && defs.segments[segmentId] && onReference && (
          <Row label={t('detail.definition')}>
            <RefLink
              target={{ kind: 'segment', id: segmentId, version: defs.version }}
              onReference={onReference}
            >
              {t('ref.open')}: {segmentId}
            </RefLink>
          </Row>
        )}
        {node.dt && (
          <Row label={t('detail.datatype')}>
            {dtDef ? (
              <RefLink
                target={{ kind: 'datatype', id: node.dt, version: defs.version }}
                onReference={onReference}
              >
                {node.dt}
              </RefLink>
            ) : (
              <span className="font-mono">{node.dt}</span>
            )}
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
            {table ? (
              <RefLink
                target={{ kind: 'table', id: def.table, version: defs.version }}
                onReference={onReference}
              >
                {def.table}
              </RefLink>
            ) : (
              <span className="font-mono">{def.table}</span>
            )}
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

      <PathCopy path={node.path} />

      {editable && <EditBox key={`${node.path}:${node.raw}`} node={node} onEdit={onEdit} />}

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
