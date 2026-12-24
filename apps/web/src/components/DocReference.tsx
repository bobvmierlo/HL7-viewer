import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ElementDef } from '@hl7-viewer/fhir';
import {
  DOC_KINDS,
  docEntries,
  docEntry,
  docUsages,
  elementsOf,
  filterDocEntries,
  splitType,
  standardOf,
  typeRef,
  type DocDefinitions,
  type DocRef,
} from '../docReference';
import { routePath, type Lang } from '../routes';
import { cell, indent, linkClass, NavLink, Spacer, Toggle } from './refParts';

interface Props {
  defs: DocDefinitions;
  nav: DocRef;
  onNav: (nav: DocRef) => void;
}

/** More than this is not read as a list; the search narrows it down. */
const MAX_LISTED = 400;
const INLINE_CODES = 40;
const smallButton =
  'rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

interface Ctx {
  defs: DocDefinitions;
  expanded: Set<string>;
  toggle: (key: string) => void;
  go: (ref: DocRef) => void;
  href: (ref: DocRef) => string | undefined;
}

function Link({ to, ctx, children }: { to: DocRef | undefined; ctx: Ctx; children: ReactNode }) {
  if (!to) return <span className="font-mono">{children}</span>;
  return (
    <NavLink
      href={ctx.href(to)}
      onGo={() => ctx.go(to)}
      className={linkClass}
      testId={`ref-link-${to.kind}-${to.id}`}
    >
      {children}
    </NavLink>
  );
}

function Types({ el, ctx }: { el: ElementDef; ctx: Ctx }) {
  return (
    <>
      {el.types.map((type, i) => {
        const { name, targets } = splitType(type);
        return (
          <Fragment key={type}>
            {i > 0 && ' | '}
            <Link to={typeRef(ctx.defs.fhir, name)} ctx={ctx}>
              {name}
            </Link>
            {targets.length > 0 && (
              <>
                (
                {targets.map((target, n) => (
                  <Fragment key={target}>
                    {n > 0 && ' | '}
                    <Link to={typeRef(ctx.defs.fhir, target)} ctx={ctx}>
                      {target}
                    </Link>
                  </Fragment>
                ))}
                )
              </>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

/** Elements of a type; one with a composite datatype or a code list opens in place. */
function ElementRows({
  type,
  prefix,
  depth,
  ctx,
}: {
  type: string;
  prefix: string;
  depth: number;
  ctx: Ctx;
}) {
  const { t } = useTranslation();
  const { fhir } = ctx.defs;
  return elementsOf(fhir, type).map((el) => {
    const path = `${prefix}.${el.name}`;
    const open = ctx.expanded.has(path);
    const only = el.types.length === 1 ? splitType(el.types[0]!).name : '';
    const inner = Object.hasOwn(fhir.types, only) && fhir.types[only]!.kind === 'type' ? only : '';
    const codes = Object.entries(el.codes ?? {});
    return (
      <Fragment key={path}>
        <tr
          className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
          data-testid={`ref-row-${path}`}
        >
          <td className={`${cell} font-mono whitespace-nowrap`} style={indent(depth)}>
            {inner || codes.length ? (
              <Toggle
                open={open}
                onClick={() => ctx.toggle(path)}
                label={t(open ? 'ref.collapse' : 'ref.expand', { path })}
              />
            ) : (
              <Spacer />
            )}
            {el.name}
          </td>
          <td className={`${cell} font-mono whitespace-nowrap`}>
            {el.min}..{el.max || '*'}
          </td>
          <td className={cell}>
            <Types el={el} ctx={ctx} />
          </td>
          <td className={cell}>
            {el.desc}
            {el.codeList && (
              <>
                {' '}
                (
                <Link to={{ kind: 'code', id: el.codeList }} ctx={ctx}>
                  {el.codeList}
                </Link>
                )
              </>
            )}
          </td>
        </tr>
        {open && inner && <ElementRows type={inner} prefix={path} depth={depth + 1} ctx={ctx} />}
        {open &&
          codes.slice(0, INLINE_CODES).map(([code, desc]) => (
            <tr key={code} className="text-slate-600 dark:text-slate-400">
              <td className={`${cell} font-mono`} style={indent(depth + 1)}>
                <span className="mr-1 text-slate-400">≡</span>
                {code}
              </td>
              <td className={cell} colSpan={3}>
                {desc}
              </td>
            </tr>
          ))}
        {open && codes.length > INLINE_CODES && (
          <tr>
            <td className={cell} colSpan={4} style={indent(depth + 1)}>
              <Link to={{ kind: 'code', id: el.codeList! }} ctx={ctx}>
                {t('ref.moreValues', { count: codes.length - INLINE_CODES })}
              </Link>
            </td>
          </tr>
        )}
      </Fragment>
    );
  });
}

function Usages({ nav, ctx }: { nav: DocRef; ctx: Ctx }) {
  const { t } = useTranslation();
  const list = useMemo(() => docUsages(ctx.defs.fhir, nav), [ctx.defs.fhir, nav]);
  if (!list.length) return null;
  return (
    <details open={list.length <= 60} className="text-sm">
      <summary className="cursor-pointer font-semibold">
        {t(nav.kind === 'resource' ? 'ref.doc.referencedBy' : 'ref.usedIn')} ({list.length})
      </summary>
      <p className="mt-1 leading-relaxed" data-testid="ref-usages">
        {list.map((u, i) => (
          <Fragment key={u.path}>
            {i > 0 && ', '}
            <Link to={u.ref} ctx={ctx}>
              {u.path}
            </Link>
          </Fragment>
        ))}
      </p>
    </details>
  );
}

function Detail({ nav, ctx }: { nav: DocRef & { id: string }; ctx: Ctx }) {
  const { t } = useTranslation();
  const { fhir, dicom } = ctx.defs;
  if (nav.kind === 'tag') {
    const [vr, vm, , retired] = dicom.tags[nav.id]!;
    const facts: [string, string][] = [
      [t('doc.row.vr'), vr],
      [t('doc.row.vm'), vm],
    ];
    return (
      <>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          {facts.map(([label, value]) => (
            <Fragment key={label}>
              <dt className="font-medium text-slate-600 dark:text-slate-400">{label}</dt>
              <dd className="font-mono">{value || '–'}</dd>
            </Fragment>
          ))}
        </dl>
        {retired && <p className="text-sm">{t('ref.doc.retired')}</p>}
        {nav.id.includes('x') && <p className="text-sm">{t('ref.doc.repeating')}</p>}
      </>
    );
  }
  if (nav.kind === 'uid') return null;
  if (nav.kind === 'code') {
    return (
      <>
        <table className="text-left text-sm" data-testid="ref-table">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className={cell}>{t('ref.col.code')}</th>
              <th className={cell}>{t('ref.col.desc')}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(fhir.codes[nav.id]!).map(([code, desc]) => (
              <tr key={code} className="border-t border-slate-100 dark:border-slate-800">
                <td className={`${cell} font-mono`}>{code}</td>
                <td className={cell}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Usages nav={nav} ctx={ctx} />
      </>
    );
  }
  const primitive = fhir.types[nav.id]!.kind === 'primitive';
  return (
    <>
      {primitive ? (
        <p className="text-sm text-slate-500">{t('ref.doc.primitive')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="ref-table">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className={cell}>{t('ref.col.element')}</th>
                <th className={cell}>{t('doc.row.cardinality')}</th>
                <th className={cell}>{t('doc.row.datatype')}</th>
                <th className={cell}>{t('ref.col.desc')}</th>
              </tr>
            </thead>
            <tbody>
              <ElementRows type={nav.id} prefix={nav.id} depth={0} ctx={ctx} />
            </tbody>
          </table>
        </div>
      )}
      <Usages nav={nav} ctx={ctx} />
    </>
  );
}

/** Browse FHIR R4 (resources, datatypes, code lists) or DICOM (tags, unique identifiers). */
export function DocReference({ defs, nav, onNav }: Props) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<DocRef[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const standard = standardOf(nav.kind);
  const all = useMemo(() => docEntries(defs, nav.kind), [defs, nav.kind]);
  const list = useMemo(() => filterDocEntries(all, query), [all, query]);
  const entry = docEntry(defs, nav);

  const navigate = (next: DocRef, remember = true) => {
    if (remember && nav.id) setHistory([...history.slice(-49), nav]);
    if (next.kind !== nav.kind) setQuery('');
    setExpanded(new Set());
    onNav(next);
  };
  const ctx: Ctx = {
    defs,
    expanded,
    toggle: (key) => {
      const next = new Set(expanded);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setExpanded(next);
    },
    go: navigate,
    href: (doc) => (__OFFLINE__ ? undefined : routePath({ lang: i18n.language as Lang, doc })),
  };

  return (
    <section className="space-y-3" data-testid="doc-reference">
      <div className="flex flex-wrap gap-1 text-sm" role="tablist" aria-label={t('ref.kinds')}>
        {DOC_KINDS[standard].map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={nav.kind === k}
            data-testid={`ref-kind-${k}`}
            onClick={() => navigate({ kind: k }, false)}
            className={`rounded px-3 py-1 ${
              nav.kind === k
                ? 'bg-teal-700 text-white dark:bg-teal-600'
                : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            {t(`ref.doc.kind.${k}`)}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-[20rem_1fr]">
        <div className="min-w-0 space-y-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(`ref.doc.search.${standard}`)}
            aria-label={t(`ref.doc.search.${standard}`)}
            spellCheck={false}
            autoComplete="off"
            data-testid="ref-search"
            className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-sm dark:border-slate-700"
          />
          <p className="text-xs text-slate-500">{t('ref.count', { count: list.length })}</p>
          <ul
            className="max-h-[70vh] overflow-y-auto rounded border border-slate-200 text-sm dark:border-slate-800"
            data-testid="ref-list"
          >
            {list.slice(0, MAX_LISTED).map((e) => (
              <li key={e.id}>
                <NavLink
                  href={ctx.href({ kind: nav.kind, id: e.id })}
                  onGo={() => navigate({ kind: nav.kind, id: e.id })}
                  current={nav.id === e.id}
                  testId={`ref-item-${e.id}`}
                  className={`flex w-full gap-2 px-2 py-1 text-left ${
                    nav.id === e.id
                      ? 'bg-sky-100 dark:bg-sky-900/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                  } ${nav.kind === 'uid' ? 'flex-col gap-0' : ''}`}
                >
                  <span className="shrink-0 font-mono font-semibold">{e.label}</span>
                  <span className="truncate text-slate-600 dark:text-slate-400" title={e.desc}>
                    {e.desc}
                  </span>
                </NavLink>
              </li>
            ))}
            {list.length > MAX_LISTED && (
              <li className="px-2 py-1 text-slate-500">
                {t('ref.doc.more', { count: list.length - MAX_LISTED })}
              </li>
            )}
          </ul>
        </div>

        <div className="min-w-0 space-y-3">
          {!nav.id ? (
            <p className="text-sm text-slate-500">{t(`ref.doc.hint.${standard}`)}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs tracking-wide text-slate-500 uppercase">
                    {t(`ref.doc.kind.${nav.kind}`)} · {t(`ref.standard.${standard}`)}
                  </p>
                  <h2 className="font-mono text-lg font-bold break-all" data-testid="ref-title">
                    {entry?.label ?? nav.id}
                  </h2>
                  <p className="font-semibold">{entry?.desc}</p>
                </div>
                <div className="flex flex-wrap gap-1 text-sm">
                  {history.length > 0 && (
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => {
                        const prev = history[history.length - 1]!;
                        setHistory(history.slice(0, -1));
                        navigate(prev, false);
                      }}
                      data-testid="ref-back"
                    >
                      ← {t('ref.back')}
                    </button>
                  )}
                  {expanded.size > 0 && (
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => setExpanded(new Set())}
                    >
                      {t('tree.collapseAll')}
                    </button>
                  )}
                </div>
              </div>
              {entry ? (
                <Detail nav={{ kind: nav.kind, id: nav.id }} ctx={ctx} />
              ) : (
                <p className="text-sm text-slate-500">{t('ref.doc.unknown', { id: nav.id })}</p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
