import { Fragment, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AVAILABLE_VERSIONS,
  DEFAULT_VERSION,
  type ElementDef,
  type Reference,
  type StructureNode,
  type Tables,
  type VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import {
  cardinality,
  entries,
  eventsUsing,
  filterEntries,
  messagesWithSegment,
  profileOrigins,
  refRouteOf,
  repeats,
  structureKeys,
  usages,
  type Origins,
  type RefKind,
  type RefTarget,
} from '../referenceModel';
import { applyProfiles, type Profile } from '@hl7-viewer/hl7v2-profiles';
import { localized } from '../profiles';
import { refPath, type Lang } from '../routes';

export interface RefNav {
  version: string;
  kind: RefKind;
  id?: string;
}

interface Props {
  /** The base standard, without profiles. */
  reference: Reference;
  /** Active profiles, laid over the standard unless the user turns them off here. */
  profiles: readonly Profile[];
  nav: RefNav;
  onNav: (nav: RefNav) => void;
}

const KINDS: RefKind[] = ['message', 'segment', 'datatype', 'table'];
/** Datatypes can refer to each other; the standard never nests deeper than this. */
const MAX_DEPTH = 4;
/** Table values shown inline before pointing to the table page. */
const INLINE_VALUES = 40;

const selectClass =
  'rounded border border-slate-300 bg-transparent px-2 py-1 dark:border-slate-700 dark:bg-slate-950';
const linkClass = 'font-mono text-teal-700 hover:underline dark:text-teal-400';
const cell = 'px-2 py-0.5 align-top';

interface Ctx {
  defs: VersionDefinitions;
  tables: Tables;
  expanded: Set<string>;
  toggle: (key: string) => void;
  go: (target: RefTarget) => void;
  /** Address of a target, so links open in a new tab and search engines can follow them. */
  href: (target: RefTarget) => string | undefined;
  /** Where profile definitions come from; null when profiles are off. */
  origins: Origins | null;
}

/** Marks a definition that a profile added or changed. */
function ProfileBadge({ profile, changed }: { profile: Profile | undefined; changed?: boolean }) {
  const { t, i18n } = useTranslation();
  if (!profile) return null;
  const name = localized(profile.name, i18n.language);
  return (
    <span
      className="ml-1.5 inline-block rounded bg-violet-100 px-1 font-sans text-[0.7rem] font-medium text-violet-800 dark:bg-violet-900/50 dark:text-violet-200"
      title={t(changed ? 'ref.changedBy' : 'ref.addedBy', { profile: name })}
      data-testid="ref-profile-badge"
    >
      {name}
    </span>
  );
}

function Toggle({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={label}
      className="inline-block w-4 shrink-0 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
    >
      {open ? '▾' : '▸'}
    </button>
  );
}

function Spacer() {
  return <span className="inline-block w-4 shrink-0" />;
}

/**
 * A link to a place in the reference: a real link where the site has addresses (new tab, search
 * engines), a button in the offline file. A plain click navigates inside the app.
 */
function NavLink({
  href,
  onGo,
  className,
  testId,
  current,
  children,
}: {
  href: string | undefined;
  onGo: () => void;
  className: string;
  testId: string;
  current?: boolean;
  children: ReactNode;
}) {
  const aria = current ? { 'aria-current': 'page' as const } : {};
  if (!href) {
    return (
      <button type="button" className={className} onClick={onGo} data-testid={testId} {...aria}>
        {children}
      </button>
    );
  }
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onGo();
  };
  return (
    <a href={href} className={className} onClick={onClick} data-testid={testId} {...aria}>
      {children}
    </a>
  );
}

function Link({ target, ctx, children }: { target: RefTarget; ctx: Ctx; children: ReactNode }) {
  return (
    <NavLink
      href={ctx.href(target)}
      onGo={() => ctx.go(target)}
      className={linkClass}
      testId={`ref-link-${target.kind}-${target.id}`}
    >
      {children}
    </NavLink>
  );
}

/** Values of a table as rows of the element table, below the element that uses it. */
function TableValueRows({ table, depth, ctx }: { table: string; depth: number; ctx: Ctx }) {
  const { t } = useTranslation();
  const values = Object.entries(ctx.tables[table]?.values ?? {});
  const shown = values.slice(0, INLINE_VALUES);
  return (
    <>
      {values.length === 0 && (
        <tr>
          <td colSpan={7} className={`${cell} text-slate-500 italic`} style={indent(depth)}>
            {t('ref.noValues', { table })}
          </td>
        </tr>
      )}
      {shown.map(([code, desc]) => (
        <tr key={code} className="text-slate-600 dark:text-slate-400">
          <td className={`${cell} font-mono`} style={indent(depth)}>
            <span className="mr-1 text-slate-400">≡</span>
            {code}
            <ProfileBadge profile={ctx.origins?.values.get(`${table}|${code}`)} />
          </td>
          <td className={cell} colSpan={6}>
            {desc}
          </td>
        </tr>
      ))}
      {values.length > shown.length && (
        <tr>
          <td colSpan={7} className={cell} style={indent(depth)}>
            <Link target={{ kind: 'table', id: table }} ctx={ctx}>
              {t('ref.moreValues', { count: values.length - shown.length })}
            </Link>
          </td>
        </tr>
      )}
    </>
  );
}

function indent(depth: number) {
  return { paddingLeft: `${0.5 + depth * 1.1}rem` };
}

/**
 * Fields of a segment or components of a datatype, recursively: a composite datatype opens into
 * its components (subvelden) and those into subcomponents; a coded element opens into its table.
 */
function ElementRows({
  elements,
  owner,
  prefix,
  sep,
  keyPrefix,
  depth,
  seen,
  ctx,
}: {
  elements: Array<ElementDef | null>;
  /** Segment (fields) or datatype (components) the elements belong to. */
  owner: string;
  prefix: string;
  sep: string;
  keyPrefix: string;
  depth: number;
  /** Datatypes on the way down, to stop on a cycle. */
  seen: string[];
  ctx: Ctx;
}) {
  const { t } = useTranslation();
  return (
    <>
      {elements.map((e, i) => {
        const path = `${prefix}${sep}${i + 1}`;
        const key = `${keyPrefix}${path}`;
        if (!e) {
          return (
            <tr key={key} className="text-slate-400">
              <td className={`${cell} font-mono whitespace-nowrap`} style={indent(depth)}>
                <Spacer />
                {path}
              </td>
              <td className={`${cell} italic`} colSpan={6}>
                {t('ref.withdrawn')}
              </td>
            </tr>
          );
        }
        const components = ctx.defs.datatypes[e.dt]?.components ?? [];
        const composite = components.length > 0 && depth < MAX_DEPTH && !seen.includes(e.dt);
        const hasTable = !!e.table;
        const open = ctx.expanded.has(key);
        const tableDesc = e.table ? ctx.tables[e.table]?.desc : undefined;
        const changedBy = ctx.origins?.elements.get(
          /^[A-Z][A-Z0-9]{2}$/.test(owner) && sep === '-'
            ? `${owner}-${i + 1}`
            : `${owner}.${i + 1}`,
        );
        return (
          <Fragment key={key}>
            <tr
              className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
              data-testid={`ref-row-${path}`}
            >
              <td className={`${cell} font-mono whitespace-nowrap`} style={indent(depth)}>
                {composite || hasTable ? (
                  <Toggle
                    open={open}
                    onClick={() => ctx.toggle(key)}
                    label={t(open ? 'ref.collapse' : 'ref.expand', { path })}
                  />
                ) : (
                  <Spacer />
                )}
                {path}
              </td>
              <td className={cell}>
                {e.name}
                <ProfileBadge profile={changedBy} changed />
              </td>
              <td className={cell}>
                {ctx.defs.datatypes[e.dt] ? (
                  <Link target={{ kind: 'datatype', id: e.dt }} ctx={ctx}>
                    {e.dt}
                  </Link>
                ) : (
                  <span className="font-mono">{e.dt}</span>
                )}
              </td>
              <td className={`${cell} font-mono`} title={e.opt && t(`detail.opt.${e.opt}`)}>
                {e.opt ?? ''}
              </td>
              <td className={`${cell} font-mono`}>{repeats(e)}</td>
              <td className={`${cell} font-mono`}>{e.confLen ?? e.len ?? ''}</td>
              <td className={cell}>
                {e.table && (
                  <span title={tableDesc}>
                    <Link target={{ kind: 'table', id: e.table }} ctx={ctx}>
                      {e.table}
                    </Link>
                  </span>
                )}
              </td>
            </tr>
            {open && composite && (
              <ElementRows
                elements={components}
                owner={e.dt}
                prefix={path}
                sep="."
                keyPrefix={keyPrefix}
                depth={depth + 1}
                seen={[...seen, e.dt]}
                ctx={ctx}
              />
            )}
            {open && hasTable && <TableValueRows table={e.table!} depth={depth + 1} ctx={ctx} />}
          </Fragment>
        );
      })}
    </>
  );
}

/** Groups and segments of a message structure; a segment opens into its fields. */
function StructureRows({
  nodes,
  keyPrefix,
  depth,
  ctx,
}: {
  nodes: StructureNode[];
  keyPrefix: string;
  depth: number;
  ctx: Ctx;
}) {
  const { t } = useTranslation();
  return (
    <>
      {nodes.map((n, i) => {
        const key = `${keyPrefix}/${i}`;
        const open = ctx.expanded.has(key);
        const card = cardinality(n.min, n.max);
        if (n.children) {
          return (
            <Fragment key={key}>
              <tr className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
                <td className={`${cell} font-semibold whitespace-nowrap`} style={indent(depth)}>
                  <Toggle
                    open={open}
                    onClick={() => ctx.toggle(key)}
                    label={t(open ? 'ref.collapse' : 'ref.expand', { path: n.group ?? '' })}
                  />
                  {n.choice ? t('ref.choice') : n.group}
                </td>
                <td className={`${cell} text-slate-500`}>{t('ref.group')}</td>
                <td className={cell} />
                <td className={`${cell} font-mono`}>{n.min > 0 ? 'R' : 'O'}</td>
                <td className={`${cell} font-mono`}>{card}</td>
                <td className={cell} colSpan={2} />
              </tr>
              {open && (
                <StructureRows nodes={n.children} keyPrefix={key} depth={depth + 1} ctx={ctx} />
              )}
            </Fragment>
          );
        }
        const seg = n.seg ?? '';
        const def = ctx.defs.segments[seg];
        return (
          <Fragment key={key}>
            <tr
              className="border-t border-slate-200 dark:border-slate-800"
              data-testid={`ref-seg-${seg}`}
            >
              <td className={`${cell} whitespace-nowrap`} style={indent(depth)}>
                {def ? (
                  <Toggle
                    open={open}
                    onClick={() => ctx.toggle(key)}
                    label={t(open ? 'ref.collapse' : 'ref.expand', { path: seg })}
                  />
                ) : (
                  <Spacer />
                )}
                {def ? (
                  <Link target={{ kind: 'segment', id: seg }} ctx={ctx}>
                    {seg}
                  </Link>
                ) : (
                  <span className="font-mono">{seg}</span>
                )}
                <ProfileBadge profile={ctx.origins?.segments.get(seg)} />
              </td>
              <td className={cell}>{def?.desc ?? ''}</td>
              <td className={cell} />
              <td className={`${cell} font-mono`}>{n.min > 0 ? 'R' : 'O'}</td>
              <td className={`${cell} font-mono`}>{card}</td>
              <td className={cell} colSpan={2} />
            </tr>
            {open && def && (
              <ElementRows
                elements={def.fields}
                owner={seg}
                prefix={seg}
                sep="-"
                keyPrefix={`${key}:`}
                depth={depth + 1}
                seen={[]}
                ctx={ctx}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}

function ElementTable({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm" data-testid="ref-table">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className={cell}>{t('ref.col.element')}</th>
            <th className={cell}>{t('ref.col.name')}</th>
            <th className={cell}>{t('ref.col.datatype')}</th>
            <th className={cell} title={t('detail.optionality')}>
              {t('ref.col.opt')}
            </th>
            <th className={cell} title={t('detail.repeat')}>
              {t('ref.col.repeat')}
            </th>
            <th className={cell} title={t('detail.length')}>
              {t('ref.col.length')}
            </th>
            <th className={cell}>{t('ref.col.table')}</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function UsageList({ title, items }: { title: string; items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <details className="rounded border border-slate-200 dark:border-slate-700">
      <summary className="cursor-pointer px-2 py-1 text-sm font-medium">
        {title} ({items.length})
      </summary>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 px-2 py-2 text-sm">{items}</ul>
    </details>
  );
}

function Detail({ nav, ctx }: { nav: RefNav & { id: string }; ctx: Ctx }) {
  const { t } = useTranslation();
  const { defs, tables } = ctx;
  const unknown = (
    <p className="text-amber-700" data-testid="ref-unknown">
      {t('ref.unknown', { id: nav.id, version: defs.version })}
    </p>
  );

  if (nav.kind === 'message') {
    const name = defs.messages[nav.id] ? nav.id : defs.events[nav.id];
    const msg = name ? defs.messages[name] : undefined;
    if (!name || !msg) return unknown;
    const events = eventsUsing(defs, name);
    return (
      <div className="space-y-3">
        {name !== nav.id && (
          <p className="text-sm">
            {t('ref.usesStructure')}{' '}
            <Link target={{ kind: 'message', id: name }} ctx={ctx}>
              {name}
            </Link>
          </p>
        )}
        {events.length > 0 && (
          <p className="text-sm">
            <span className="text-slate-600 dark:text-slate-400">{t('ref.events')}: </span>
            {events.map((ev, i) => (
              <span key={ev}>
                {i > 0 && ', '}
                <span className="font-mono">{ev}</span>
              </span>
            ))}
          </p>
        )}
        <ElementTable>
          <StructureRows nodes={msg.children} keyPrefix="" depth={0} ctx={ctx} />
        </ElementTable>
      </div>
    );
  }

  if (nav.kind === 'segment') {
    const seg = defs.segments[nav.id];
    if (!seg) return unknown;
    const msgs = messagesWithSegment(defs, nav.id);
    return (
      <div className="space-y-3">
        <ElementTable>
          <ElementRows
            elements={seg.fields}
            owner={nav.id}
            prefix={nav.id}
            sep="-"
            keyPrefix=""
            depth={0}
            seen={[]}
            ctx={ctx}
          />
        </ElementTable>
        <UsageList
          title={t('ref.usedInMessages')}
          items={msgs.map((m) => (
            <li key={m}>
              <Link target={{ kind: 'message', id: m }} ctx={ctx}>
                {m}
              </Link>
            </li>
          ))}
        />
      </div>
    );
  }

  if (nav.kind === 'datatype') {
    const dt = defs.datatypes[nav.id];
    if (!dt) return unknown;
    const used = usages(defs, { dt: nav.id });
    return (
      <div className="space-y-3">
        {dt.components?.length ? (
          <ElementTable>
            <ElementRows
              elements={dt.components}
              owner={nav.id}
              prefix={nav.id}
              sep="."
              keyPrefix=""
              depth={0}
              seen={[nav.id]}
              ctx={ctx}
            />
          </ElementTable>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('ref.primitive')}</p>
        )}
        <UsageList
          title={t('ref.usedIn')}
          items={used.map((u) => (
            <li key={u.path} title={u.name}>
              <Link target={{ kind: u.kind, id: u.owner }} ctx={ctx}>
                {u.path}
              </Link>
            </li>
          ))}
        />
      </div>
    );
  }

  const table = tables[nav.id];
  if (!table) return unknown;
  const used = usages(defs, { table: nav.id });
  const values = Object.entries(table.values);
  return (
    <div className="space-y-3">
      <UsageList
        title={t('ref.usedIn')}
        items={used.map((u) => (
          <li key={u.path} title={u.name}>
            <Link target={{ kind: u.kind, id: u.owner }} ctx={ctx}>
              {u.path}
            </Link>
          </li>
        ))}
      />
      {values.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t('ref.noValues', { table: nav.id })}
        </p>
      ) : (
        <table className="w-full text-left text-sm" data-testid="ref-values">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className={cell}>{t('ref.col.code')}</th>
              <th className={cell}>{t('ref.col.desc')}</th>
            </tr>
          </thead>
          <tbody>
            {values.map(([code, desc]) => (
              <tr key={code} className="odd:bg-slate-50 dark:odd:bg-slate-900">
                <td className={`${cell} font-mono`}>
                  {code}
                  <ProfileBadge profile={ctx.origins?.values.get(`${nav.id}|${code}`)} />
                </td>
                <td className={cell}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function titleOf(defs: VersionDefinitions, tables: Tables, nav: RefNav & { id: string }) {
  switch (nav.kind) {
    case 'message': {
      const name = defs.messages[nav.id] ? nav.id : defs.events[nav.id];
      return name ? defs.messages[name]?.desc : undefined;
    }
    case 'segment':
      return defs.segments[nav.id]?.desc;
    case 'datatype':
      return defs.datatypes[nav.id]?.desc;
    case 'table':
      return tables[nav.id]?.desc;
  }
}

/**
 * Browse the HL7 v2 standard per version: message structures, segments, datatypes and tables,
 * each opening recursively down to subcomponents and table values.
 */
export function ReferenceBrowser({ reference: base, profiles, nav, onNav }: Props) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [withProfiles, setWithProfiles] = useState(true);
  const active = useMemo(() => (withProfiles ? [...profiles] : []), [withProfiles, profiles]);
  const reference = useMemo(() => applyProfiles(base, active), [base, active]);
  const origins = useMemo(
    () => (active.length ? profileOrigins(active, nav.version) : null),
    [active, nav.version],
  );
  const [history, setHistory] = useState<RefNav[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const defs = reference.versions.get(nav.version);
  const list = useMemo(
    () => (defs ? filterEntries(entries(defs, reference.tables, nav.kind), query) : []),
    [defs, reference.tables, nav.kind, query],
  );
  if (!defs) return null;

  const hrefFor = (target: RefNav) =>
    __OFFLINE__
      ? undefined
      : refPath(i18n.language as Lang, refRouteOf(target, base, DEFAULT_VERSION));

  const navigate = (next: RefNav, remember = true) => {
    if (remember && nav.id) setHistory([...history.slice(-49), nav]);
    setExpanded(new Set());
    onNav(next);
  };

  const ctx: Ctx = {
    defs,
    tables: reference.tables,
    expanded,
    origins,
    toggle: (key) => {
      const next = new Set(expanded);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setExpanded(next);
    },
    go: (target) => {
      if (target.kind !== nav.kind) setQuery('');
      navigate({ version: target.version ?? nav.version, kind: target.kind, id: target.id });
    },
    href: (target) =>
      hrefFor({ version: target.version ?? nav.version, kind: target.kind, id: target.id }),
  };

  const message =
    nav.kind === 'message' && nav.id
      ? (defs.messages[nav.id] ?? defs.messages[defs.events[nav.id] ?? ''])
      : undefined;

  return (
    <section className="space-y-3" data-testid="reference">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          <span className="font-semibold">{t('ref.version')}</span>
          <select
            value={nav.version}
            onChange={(e) => navigate({ ...nav, version: e.target.value }, false)}
            className={selectClass}
            data-testid="ref-version"
          >
            {AVAILABLE_VERSIONS.map((v) => (
              <option key={v} value={v}>
                HL7 v{v}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-1" role="tablist" aria-label={t('ref.kinds')}>
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={nav.kind === k}
              data-testid={`ref-kind-${k}`}
              onClick={() => {
                setQuery('');
                navigate({ version: nav.version, kind: k }, false);
              }}
              className={`rounded px-3 py-1 ${
                nav.kind === k
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t(`ref.kind.${k}`)}
            </button>
          ))}
        </div>
        {profiles.length > 0 && (
          <label className="ml-auto flex items-center gap-1" data-testid="ref-profiles">
            <input
              type="checkbox"
              checked={withProfiles}
              onChange={(e) => setWithProfiles(e.target.checked)}
            />
            {t('ref.withProfiles', {
              profiles: profiles.map((p) => localized(p.name, i18n.language)).join(', '),
            })}
          </label>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <div className="space-y-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('ref.search')}
            aria-label={t('ref.search')}
            data-testid="ref-search"
            className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-sm dark:border-slate-700"
          />
          <p className="text-xs text-slate-500">{t('ref.count', { count: list.length })}</p>
          <ul
            className="max-h-[70vh] overflow-y-auto rounded border border-slate-200 text-sm dark:border-slate-800"
            data-testid="ref-list"
          >
            {list.map((e) => (
              <li key={e.id}>
                <NavLink
                  href={hrefFor({ version: nav.version, kind: nav.kind, id: e.id })}
                  onGo={() => navigate({ version: nav.version, kind: nav.kind, id: e.id })}
                  current={nav.id === e.id}
                  testId={`ref-item-${e.id}`}
                  className={`flex w-full gap-2 px-2 py-1 text-left ${
                    nav.id === e.id
                      ? 'bg-sky-100 dark:bg-sky-900/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <span className="shrink-0 font-mono font-semibold">
                    {e.id}
                    <ProfileBadge
                      profile={
                        nav.kind === 'segment'
                          ? origins?.segments.get(e.id)
                          : nav.kind === 'table'
                            ? origins?.tables.get(e.id)
                            : undefined
                      }
                      changed={nav.kind === 'table' && !!base.tables[e.id]}
                    />
                  </span>
                  <span className="truncate text-slate-600 dark:text-slate-400" title={e.desc}>
                    {e.alias ? `→ ${e.alias}` : e.desc}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 space-y-3">
          {nav.id ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs tracking-wide text-slate-500 uppercase">
                    {t(`ref.kind.${nav.kind}`)} · HL7 v{defs.version}
                  </p>
                  <h2 className="font-mono text-lg font-bold" data-testid="ref-title">
                    {nav.id}
                  </h2>
                  <p className="font-semibold">
                    {titleOf(defs, reference.tables, { ...nav, id: nav.id })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1 text-sm">
                  {history.length > 0 && (
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      onClick={() => {
                        const prev = history[history.length - 1]!;
                        setHistory(history.slice(0, -1));
                        setExpanded(new Set());
                        onNav(prev);
                      }}
                      data-testid="ref-back"
                    >
                      ← {t('ref.back')}
                    </button>
                  )}
                  {message && (
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      onClick={() => setExpanded(new Set(structureKeys(message.children)))}
                      data-testid="ref-expand-all"
                    >
                      {t('tree.expandAll')}
                    </button>
                  )}
                  {expanded.size > 0 && (
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      onClick={() => setExpanded(new Set())}
                    >
                      {t('tree.collapseAll')}
                    </button>
                  )}
                </div>
              </div>
              <Detail nav={{ ...nav, id: nav.id }} ctx={ctx} />
            </>
          ) : (
            <p className="text-sm text-slate-500">{t('ref.hint')}</p>
          )}
        </div>
      </div>
    </section>
  );
}
