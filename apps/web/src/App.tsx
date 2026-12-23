import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectFormat, type Diagnostic } from '@hl7-viewer/core';
import {
  AVAILABLE_VERSIONS,
  DEFAULT_VERSION,
  preloadAll,
  type Reference,
} from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2, type Message } from '@hl7-viewer/hl7v2-parser';
import {
  applyProfiles,
  nlPatient,
  parseProfile,
  validateWithProfiles,
} from '@hl7-viewer/hl7v2-profiles';
import {
  anonymise,
  buildAck,
  detectPersonalData,
  escapeValue,
  toJson,
  toXml,
  type AckCode,
} from '@hl7-viewer/hl7v2-tools';
import {
  anonymiseEdifact,
  detectEdiPersonalData,
  escapeEdi,
  parseEdifact,
  validateEdifact,
} from '@hl7-viewer/edifact';
import { LANGUAGES, setLanguage, type Language } from './i18n';
import { getTheme, setTheme, THEMES, type Theme } from './theme';
import { COUNTS_VISITS, trackUse } from './visit';
import { NetworkIndicator } from './components/NetworkIndicator';
import { Inspector, type ViewMode } from './components/Inspector';
import { Hl7Editor, type HoverInfo } from './components/Hl7Editor';
import { CompareView } from './components/CompareView';
import { ReferenceBrowser, type RefNav } from './components/ReferenceBrowser';
import { canonicalVersion, refRouteOf, type RefTarget } from './referenceModel';
import { parseRoute, routePath, type Lang, type RefRoute, type Route } from './routes';
import { pageMeta } from './seo';
import { About } from './components/About';
import { Credits } from './components/Credits';
import { FeedbackButton } from './components/FeedbackButton';
import { OutputPanel, smallButton } from './components/OutputPanel';
import { PiiBanner } from './components/PiiBanner';
import {
  ancestorsOf,
  buildMessageView,
  findNode,
  flatten,
  nodeAt,
  type MessageView,
  type TreeNode,
} from './model';
import { EDI_EXAMPLES, EXAMPLES, exampleText, translateExample } from './example';
import { buildEdiViews, ediMessageAt } from './ediModel';
import { EdiInspector } from './components/EdiInspector';
import { diagnosticText } from './diagnostics';
import { ProfileMenu } from './components/ProfileMenu';
import { allProfiles, loadActive, loadOwnProfiles, saveActive, saveOwnProfiles } from './profiles';

// Views per message, built on demand (hover and cursor can point into any message).
const viewCache = new WeakMap<Message, { reference: Reference; view: MessageView }>();
function cachedView(message: Message, reference: Reference): MessageView {
  const hit = viewCache.get(message);
  if (hit && hit.reference === reference) return hit.view;
  const view = buildMessageView(message, reference);
  viewCache.set(message, { reference, view });
  return view;
}

const buttonClass =
  'rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const selectClass =
  'rounded border border-slate-300 bg-transparent px-2 py-1 dark:border-slate-700 dark:bg-slate-950';

interface Selection {
  path: string;
  /** Where the selection was made; decides which side scrolls to it (a finding: both). */
  source: 'editor' | 'inspector' | 'finding';
}

type Output = { kind: 'ack' } | { kind: 'json' } | { kind: 'xml' };
type AppMode = 'inspect' | 'compare' | 'reference';

/** The address the page was opened at; the offline file has none. */
const initialRoute: Route | null = __OFFLINE__
  ? null
  : parseRoute(location.pathname, location.search);

/** Where a reference URL points; without a version in it, the version that page shows. */
function navFromRoute(ref: RefRoute, reference: Reference | null): RefNav {
  const kind = ref.kind ?? 'message';
  const version =
    ref.version ??
    (reference
      ? canonicalVersion(reference.versions, reference.tables, kind, ref.id, DEFAULT_VERSION)
      : DEFAULT_VERSION);
  return { version, kind, ...(ref.id ? { id: ref.id } : {}) };
}

/** Names, numbers and other personal values in a message; an example has only fictitious ones. */
function personalValues(input: string): string[] {
  if (translateExample(input, 'nl') !== undefined) return [];
  const format = detectFormat(input);
  if (format === 'hl7v2') return anonymise(input, parseHl7v2(input)).originals;
  if (format !== 'edifact') return [];
  const parsed = parseEdifact(input);
  return anonymiseEdifact(input, parsed, validateEdifact(parsed)).originals;
}

const ACK_CODES: AckCode[] = ['AA', 'AE', 'AR', 'CA', 'CE', 'CR'];

export function App() {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState('');
  const [baseReference, setReference] = useState<Reference | null>(null);
  const [ownProfiles, setOwnProfiles] = useState(loadOwnProfiles);
  const [activeIds, setActiveIds] = useState(loadActive);
  const profiles = useMemo(() => allProfiles(ownProfiles), [ownProfiles]);
  const activeProfiles = useMemo(
    () => profiles.filter((p) => activeIds.includes(p.id)),
    [profiles, activeIds],
  );
  // The standard with the active profiles laid over it: every view uses this one.
  const reference = useMemo(
    () => (baseReference ? applyProfiles(baseReference, activeProfiles) : null),
    [baseReference, activeProfiles],
  );
  const [messageIndex, setMessageIndex] = useState(0);
  const [selection, setSelection] = useState<Selection | undefined>();
  const [expanded, setExpanded] = useState<Set<string> | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [mode, setMode] = useState<ViewMode>('tree');
  const [query, setQuery] = useState('');
  const [appMode, setAppMode] = useState<AppMode>(initialRoute?.ref ? 'reference' : 'inspect');
  const [compareInput, setCompareInput] = useState('');
  const [refNav, setRefNav] = useState<RefNav | null>(() =>
    initialRoute?.ref ? navFromRoute(initialRoute.ref, null) : null,
  );
  /** Opened at the reference overview (`/naslag`): keep that address until the user moves on. */
  const [refOverview, setRefOverview] = useState(!!initialRoute?.ref && !initialRoute.ref.kind);
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [output, setOutput] = useState<Output | null>(null);
  const [ackCode, setAckCode] = useState<AckCode | null>(null);
  const [ackWarnings, setAckWarnings] = useState(false);
  const [piiDismissed, setPiiDismissed] = useState(false);
  const [notice, setNotice] = useState<{ replaced: number; freeText: string[] } | null>(null);

  // All definitions are loaded up front, so that working with a message never needs the network.
  useEffect(() => {
    let cancelled = false;
    void preloadAll().then((ref) => {
      if (cancelled) return;
      setReference(ref);
      // A reference URL without a version shows the version that has the definition, which is
      // only known now.
      const route = initialRoute?.ref;
      if (route?.id && !route.version) {
        setRefNav((nav) => (nav && nav.id === route.id ? navFromRoute(route, ref) : nav));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const lang = i18n.language as Lang;
  const route: Route =
    appMode === 'reference' && refNav
      ? { lang, ref: refOverview ? {} : refRouteOf(refNav, baseReference, DEFAULT_VERSION) }
      : { lang };
  const url = __OFFLINE__ ? null : routePath(route);

  // The address bar follows the page: a new history entry per page, the same entry when only
  // the language changes (or on the first render, e.g. `/` → `/en/` for a stored preference).
  const urlState = useRef({ first: true, lang, popped: false });
  useEffect(() => {
    if (!url) return;
    const state = urlState.current;
    if (location.pathname + location.search !== url) {
      if (state.first || state.popped || state.lang !== lang) history.replaceState(null, '', url);
      else history.pushState(null, '', url);
    }
    urlState.current = { first: false, lang, popped: false };
  }, [url, lang]);

  // Title and description follow the page, as in the prerendered HTML of that address.
  useEffect(() => {
    if (__OFFLINE__) return;
    const metaRoute: Route =
      route.ref && refNav && !refOverview
        ? { lang, ref: { ...route.ref, version: refNav.version } }
        : route;
    const meta = pageMeta((key, vars) => t(key, vars ?? {}), metaRoute, reference, DEFAULT_VERSION);
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
  }, [url, lang, refNav, refOverview, reference, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back and forward.
  useEffect(() => {
    if (__OFFLINE__) return;
    const onPop = () => {
      const next = parseRoute(location.pathname, location.search);
      urlState.current.popped = true;
      if (next.lang !== i18n.language) void i18n.changeLanguage(next.lang);
      if (next.ref) {
        setRefNav(navFromRoute(next.ref, baseReference));
        setRefOverview(!next.ref.kind);
        setAppMode('reference');
      } else {
        setAppMode((m) => (m === 'reference' ? 'inspect' : m));
      }
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, [baseReference, i18n]);

  const format = useMemo(() => detectFormat(input), [input]);
  const result = useMemo(() => (format === 'hl7v2' ? parseHl7v2(input) : null), [format, input]);
  const validation = useMemo(
    () =>
      result && baseReference ? validateWithProfiles(result, baseReference, activeProfiles) : null,
    [result, baseReference, activeProfiles],
  );
  const allDiagnostics = useMemo(
    () =>
      validation ? [...validation.input, ...validation.messages.flatMap((m) => m.diagnostics)] : [],
    [validation],
  );
  const edi = useMemo(() => {
    if (format !== 'edifact') return null;
    const parsed = parseEdifact(input);
    const validation = validateEdifact(parsed);
    return { parsed, validation, views: buildEdiViews(parsed, validation) };
  }, [format, input]);
  const ediDiagnostics = useMemo(
    () => (edi ? [...edi.parsed.diagnostics, ...edi.validation.diagnostics] : []),
    [edi],
  );
  const personalData = useMemo(
    () =>
      result
        ? detectPersonalData(result.messages)
        : edi
          ? detectEdiPersonalData(edi.parsed, edi.validation)
          : [],
    [result, edi],
  );

  const viewOf = useCallback(
    (i: number): MessageView | undefined => {
      const message = result?.messages[i];
      return message && reference ? cachedView(message, reference) : undefined;
    },
    [result, reference],
  );

  const messageCount = result?.messages.length ?? edi?.parsed.messages.length ?? 0;
  const index = Math.min(messageIndex, Math.max(0, messageCount - 1));
  const view = viewOf(index);
  const message = result?.messages[index];
  /** Tree of message `i`, HL7 or EDIFACT. */
  const segmentsOf = useCallback(
    (i: number): TreeNode[] | undefined => (edi ? edi.views[i]?.segments : viewOf(i)?.segments),
    [edi, viewOf],
  );
  const currentSegments = segmentsOf(index);
  const expandedSet = expanded ?? new Set(currentSegments?.map((s) => s.path) ?? []);
  const selectedNode =
    currentSegments && selection ? findNode(currentSegments, selection.path) : undefined;

  const patient = useMemo(
    () => (message && activeIds.includes('nl-base') ? nlPatient(message) : undefined),
    [message, activeIds],
  );

  // Which functions are used, for the anonymous count (visit.ts); nothing is sent at this point.
  useEffect(() => {
    if (appMode !== 'inspect') trackUse(appMode);
  }, [appMode]);
  useEffect(() => {
    if (output) trackUse(output.kind);
  }, [output]);

  const toggleProfile = (id: string, on: boolean) => {
    trackUse('profile');
    const next = on
      ? [...activeIds.filter((x) => x !== id), id]
      : activeIds.filter((x) => x !== id);
    setActiveIds(next);
    saveActive(next);
  };

  const importProfile = (text: string): string | undefined => {
    try {
      const profile = parseProfile(text);
      const next = [...ownProfiles.filter((p) => p.id !== profile.id), profile];
      setOwnProfiles(next);
      saveOwnProfiles(next);
      toggleProfile(profile.id, true);
      return undefined;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };

  const removeProfile = (id: string) => {
    const next = ownProfiles.filter((p) => p.id !== id);
    setOwnProfiles(next);
    saveOwnProfiles(next);
    toggleProfile(id, false);
  };

  const messageAt = useCallback(
    (pos: number) =>
      edi
        ? ediMessageAt(edi.views, pos)
        : (result?.messages.findIndex((m) => pos >= m.start && pos <= m.end) ?? -1),
    [result, edi],
  );

  /** New input (paste, typing, example): start afresh. */
  const changeInput = (value: string) => {
    setInput(value);
    setSelection(undefined);
    setExpanded(null);
    setMessageIndex(0);
    if (value.trim() === '') {
      setPiiDismissed(false);
      setNotice(null);
      setOutput(null);
    }
  };

  /** Typed or pasted by the user, unlike an example. */
  const enterInput = (value: string) => {
    changeInput(value);
    const entered = detectFormat(value);
    if (entered === 'hl7v2') trackUse('hl7');
    if (entered === 'edifact') trackUse('edifact');
  };

  const search = (value: string) => {
    if (value) trackUse('search');
    setQuery(value);
  };

  const loadExample = (text: string) => {
    changeInput(text);
    // Examples are fictitious: no need to warn about personal data.
    setPiiDismissed(true);
    setNotice(null);
  };

  // An unchanged example follows the language; an edited one stays as it is.
  useEffect(() => {
    const follow = (lng: string) => setInput((cur) => translateExample(cur, lng) ?? cur);
    i18n.on('languageChanged', follow);
    return () => i18n.off('languageChanged', follow);
  }, [i18n]);

  const onCursor = (pos: number) => {
    const i = messageAt(pos);
    const segs = i >= 0 ? segmentsOf(i) : undefined;
    const node = segs ? nodeAt(segs, pos) : undefined;
    if (!segs || !node) return;
    if (i !== index) setMessageIndex(i);
    const base = i !== index ? new Set(segs.map((s) => s.path)) : expandedSet;
    setExpanded(new Set([...base, ...ancestorsOf(segs, node.path)]));
    setSelection({ path: node.path, source: 'editor' });
  };

  const hoverAt = (pos: number): HoverInfo | undefined => {
    const i = messageAt(pos);
    const segs = i >= 0 ? segmentsOf(i) : undefined;
    const node = segs ? nodeAt(segs, pos) : undefined;
    if (!node) return undefined;
    const candidates = edi
      ? ediDiagnostics.filter((d) => d.messageIndex === undefined || d.messageIndex === i)
      : (validation?.messages[i]?.diagnostics ?? []);
    const problems = candidates
      .filter((d) => d.start !== undefined && d.end !== undefined && pos >= d.start && pos <= d.end)
      .map((d) => ({ severity: d.severity, text: diagnosticText(t, d) }));
    return {
      path: node.path,
      name: node.edi?.note ? `${node.name} — ${node.edi.note}` : node.name,
      value: node.value,
      ...(node.meaning ? { meaning: node.meaning } : {}),
      ...(problems.length ? { problems } : {}),
    };
  };

  /** Show a finding: select its node (or the segment it points at) and scroll the editor to it. */
  const onJump = (d: Diagnostic) => {
    const i = d.messageIndex ?? (d.start !== undefined ? messageAt(d.start) : -1);
    const segs = i >= 0 ? segmentsOf(i) : undefined;
    if (!segs) return;
    // Position first for EDIFACT: envelope paths (UNZ-1) can occur once per interchange.
    const byPath = d.path ? findNode(segs, d.path) : undefined;
    const byPos = d.start !== undefined ? nodeAt(segs, d.start) : undefined;
    const node = edi
      ? byPath && byPos?.path.startsWith(byPath.path)
        ? byPath
        : (byPos ?? byPath)
      : (byPath ?? byPos);
    if (!node) return;
    if (i !== index) setMessageIndex(i);
    const base = i !== index ? new Set(segs.map((s) => s.path)) : expandedSet;
    setExpanded(new Set([...base, ...ancestorsOf(segs, node.path)]));
    setSelection({ path: node.path, source: 'finding' });
  };

  const onSelect = (node: TreeNode) => setSelection({ path: node.path, source: 'inspector' });

  /** Replace a leaf value; selection and expanded nodes stay, so the result is visible. */
  const onEdit = (node: TreeNode, value: string) => {
    const text = edi
      ? escapeEdi(value, edi.parsed.delimiters)
      : message
        ? escapeValue(value, message.encoding)
        : undefined;
    if (text === undefined) return;
    trackUse('edit');
    setInput(input.slice(0, node.start) + text + input.slice(node.end));
    setSelection({ path: node.path, source: 'inspector' });
  };

  const runAnonymise = () => {
    const r = edi
      ? anonymiseEdifact(input, edi.parsed, edi.validation)
      : result
        ? anonymise(input, result)
        : undefined;
    if (!r) return;
    trackUse('anonymise');
    setInput(r.output);
    setSelection(undefined);
    setPiiDismissed(true);
    setNotice({ replaced: r.replaced, freeText: r.freeText });
  };

  // Generated output follows the current message and input.
  const current = validation?.messages[index];
  const defaultAckCode: AckCode = current?.diagnostics.some((d) => d.severity === 'error')
    ? 'AE'
    : 'AA';
  const effectiveAckCode = ackCode ?? defaultAckCode;
  const outputText = useMemo(() => {
    if (!output || !message || !reference || !current) return '';
    const defs = reference.versions.get(current.version)!;
    const ctx = {
      defs,
      groups: current.groups,
      ...(current.structure ? { structure: current.structure } : {}),
    };
    if (output.kind === 'json') return JSON.stringify(toJson(message, ctx), null, 2);
    if (output.kind === 'xml') return toXml(message, ctx);
    return buildAck(message, {
      code: effectiveAckCode,
      diagnostics: current.diagnostics.filter(
        (d) => d.severity === 'error' || (ackWarnings && d.severity === 'warning'),
      ),
      describe: (d) => diagnosticText(t, d),
    }).replaceAll('\r', '\n');
  }, [output, message, reference, current, effectiveAckCode, ackWarnings, t]);

  const hasMessages = (result?.messages.length ?? 0) > 0;

  /** Open the reference; without a target, start at the current message's structure. */
  const openReference = (target?: RefTarget) => {
    if (target) {
      setRefNav({
        version: target.version ?? refNav?.version ?? DEFAULT_VERSION,
        kind: target.kind,
        id: target.id,
      });
    } else if (!refNav) {
      setRefNav(
        view
          ? {
              version: view.defs.version,
              kind: 'message',
              ...(view.structure ? { id: view.structure.name } : {}),
            }
          : { version: DEFAULT_VERSION, kind: 'message' },
      );
    }
    setRefOverview(false);
    setAppMode('reference');
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-bold">{t('app.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('app.tagline')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <NetworkIndicator ready={reference !== null} />
            <ProfileMenu
              profiles={profiles}
              active={activeIds}
              onToggle={toggleProfile}
              onImport={importProfile}
              onRemove={removeProfile}
            />
            {COUNTS_VISITS && (
              <FeedbackButton
                className={`text-sm ${buttonClass}`}
                known={() => [input, compareInput].flatMap(personalValues)}
              />
            )}
            <label className="text-sm">
              <span className="sr-only">{t('theme.label')}</span>
              <select
                value={theme}
                onChange={(e) => {
                  const next = e.target.value as Theme;
                  setTheme(next);
                  setThemeState(next);
                }}
                className={selectClass}
                data-testid="theme"
                aria-label={t('theme.label')}
              >
                {THEMES.map((th) => (
                  <option key={th} value={th}>
                    {t(`theme.${th}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="sr-only">{t('footer.language')}</span>
              <select
                value={i18n.language}
                data-testid="language"
                onChange={(e) => setLanguage(e.target.value as Language)}
                className={selectClass}
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 px-4 text-sm" aria-label={t('mode.label')}>
          {(['inspect', 'compare', 'reference'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={appMode === m}
              data-testid={`mode-${m}`}
              onClick={() => (m === 'reference' ? openReference() : setAppMode(m))}
              className={`-mb-px border-b-2 px-3 py-2 ${
                appMode === m
                  ? 'border-teal-700 font-semibold text-teal-800 dark:border-teal-400 dark:text-teal-300'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t(`mode.${m}`)}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {appMode === 'reference' ? (
          baseReference && refNav ? (
            <ReferenceBrowser
              reference={baseReference}
              profiles={activeProfiles}
              nav={refNav}
              onNav={(next) => {
                setRefOverview(false);
                setRefNav(next);
              }}
            />
          ) : (
            <p className="text-sm text-slate-500" data-testid="ref-loading">
              {t('status.loading')}
            </p>
          )
        ) : appMode === 'compare' && reference ? (
          <CompareView
            a={input}
            b={compareInput}
            onA={changeInput}
            onB={setCompareInput}
            reference={reference}
          />
        ) : (
          <>
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{t('input.label')}</h2>
                <div className="flex flex-wrap gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      trackUse('example');
                      loadExample(exampleText(EXAMPLES[0]!, lang));
                    }}
                    className={buttonClass}
                  >
                    {t('input.example')}
                  </button>
                  <select
                    value=""
                    onChange={(e) => {
                      const ex = [...EXAMPLES, ...EDI_EXAMPLES].find(
                        (x) => x.id === e.target.value,
                      );
                      if (!ex) return;
                      trackUse('example');
                      loadExample(exampleText(ex, lang));
                    }}
                    className={selectClass}
                    data-testid="examples"
                    aria-label={t('input.examples')}
                  >
                    <option value="">{t('input.examples')}</option>
                    <optgroup label="HL7 v2">
                      {EXAMPLES.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {t(`input.exampleNames.${ex.id}`)}
                        </option>
                      ))}
                    </optgroup>
                    {lang === 'nl' && (
                      <optgroup label="EDIFACT">
                        {EDI_EXAMPLES.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {t(`input.exampleNames.${ex.id}`)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <button type="button" onClick={() => changeInput('')} className={buttonClass}>
                    {t('input.clear')}
                  </button>
                </div>
              </div>
              {personalData.length > 0 && !piiDismissed && (
                <PiiBanner
                  kinds={personalData}
                  onAnonymise={runAnonymise}
                  onDismiss={() => setPiiDismissed(true)}
                />
              )}
              <Hl7Editor
                value={input}
                onChange={enterInput}
                result={result ?? edi?.parsed ?? null}
                diagnostics={edi ? ediDiagnostics : allDiagnostics}
                highlight={
                  selectedNode
                    ? {
                        start: selectedNode.start,
                        end: selectedNode.end,
                        scroll: selection?.source !== 'editor',
                      }
                    : undefined
                }
                onCursor={onCursor}
                hoverAt={hoverAt}
                placeholder={t('input.placeholder')}
                label={t('input.label')}
              />
              <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600 dark:text-slate-400">
                <p data-testid="status">
                  {reference
                    ? t('status.ready', {
                        first: AVAILABLE_VERSIONS[0],
                        last: AVAILABLE_VERSIONS[AVAILABLE_VERSIONS.length - 1],
                      })
                    : t('status.loading')}
                </p>
                <p>
                  <span className="font-medium">{t('status.format')}: </span>
                  <span data-testid="format">
                    {input.trim() ? t(`status.formats.${format}`) : t('status.empty')}
                  </span>
                </p>
              </div>
              <p className="flex items-start gap-2 rounded border-l-4 border-teal-600 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="mt-0.5 h-4 w-4 shrink-0 fill-teal-700 dark:fill-teal-400"
                >
                  <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V6H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-.5V4.5A3.5 3.5 0 0 0 8 1Zm2 5H6V4.5a2 2 0 1 1 4 0V6Z" />
                </svg>
                <span>{t('privacy.explanation')}</span>
              </p>
            </section>

            {hasMessages && reference && (
              <section
                className="flex flex-wrap items-center gap-2 text-sm"
                aria-label={t('tools.title')}
                data-testid="tools"
              >
                <span className="font-semibold">{t('tools.title')}:</span>
                <button
                  type="button"
                  className={smallButton}
                  onClick={runAnonymise}
                  title={t('tools.anonymiseHelp')}
                  data-testid="tool-anonymise"
                >
                  {t('tools.anonymise')}
                </button>
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => {
                    setAckCode(null);
                    setOutput({ kind: 'ack' });
                  }}
                  data-testid="tool-ack"
                >
                  {t('tools.ack')}
                </button>
                <span className="ml-2 text-slate-600 dark:text-slate-400">
                  {t('tools.exportLabel')}
                </span>
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => setOutput({ kind: 'json' })}
                  data-testid="tool-json"
                >
                  {t('tools.exportJson')}
                </button>
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => setOutput({ kind: 'xml' })}
                  data-testid="tool-xml"
                >
                  {t('tools.exportXml')}
                </button>
              </section>
            )}

            {edi && edi.parsed.messages.length > 0 && (
              <section
                className="flex flex-wrap items-center gap-2 text-sm"
                aria-label={t('tools.title')}
                data-testid="tools"
              >
                <span className="font-semibold">{t('tools.title')}:</span>
                <button
                  type="button"
                  className={smallButton}
                  onClick={runAnonymise}
                  title={t('tools.anonymiseHelp')}
                  data-testid="tool-anonymise"
                >
                  {t('tools.anonymise')}
                </button>
              </section>
            )}

            {notice && (
              <div
                role="status"
                className="space-y-1 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-800 dark:bg-emerald-950"
                data-testid="anonymise-notice"
              >
                <p>
                  {notice.replaced > 0
                    ? t('tools.anonymised', { count: notice.replaced })
                    : t('tools.nothingReplaced')}
                </p>
                {notice.freeText.length > 0 && (
                  <p className="text-amber-800 dark:text-amber-300">
                    {t('tools.freeText', { paths: notice.freeText.join(', ') })}
                  </p>
                )}
              </div>
            )}

            {output && outputText && (
              <OutputPanel
                title={
                  output.kind === 'ack'
                    ? t('tools.ackTitle', { n: index + 1 })
                    : t('tools.exportTitle', {
                        n: index + 1,
                        format: output.kind.toUpperCase(),
                      })
                }
                text={outputText}
                filename={
                  output.kind === 'ack'
                    ? `ack-${index + 1}.hl7`
                    : `message-${index + 1}.${output.kind}`
                }
                mime={
                  output.kind === 'json'
                    ? 'application/json'
                    : output.kind === 'xml'
                      ? 'application/xml'
                      : 'text/plain'
                }
                {...(output.kind === 'ack'
                  ? {
                      onOpenInEditor: () => {
                        loadExample(outputText.replaceAll('\n', '\r'));
                        setOutput(null);
                      },
                      controls: (
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-2">
                            {t('tools.ackCode')}
                            <select
                              value={effectiveAckCode}
                              onChange={(e) => setAckCode(e.target.value as AckCode)}
                              className={selectClass}
                              data-testid="ack-code"
                            >
                              {ACK_CODES.map((c) => (
                                <option key={c} value={c}>
                                  {t(`tools.ackCodes.${c}`)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={ackWarnings}
                              onChange={(e) => setAckWarnings(e.target.checked)}
                            />
                            {t('tools.ackWarnings')}
                          </label>
                        </div>
                      ),
                    }
                  : { note: t('tools.exportNote') })}
                onClose={() => setOutput(null)}
              />
            )}

            {edi && (
              <EdiInspector
                parsed={edi.parsed}
                validation={edi.validation}
                views={edi.views}
                onJump={onJump}
                onEdit={onEdit}
                messageIndex={index}
                onMessageIndex={(i) => {
                  setMessageIndex(i);
                  setSelection(undefined);
                  setExpanded(null);
                }}
                selected={selection?.path}
                revealSelected={selection?.source !== 'inspector'}
                onSelect={onSelect}
                expanded={expandedSet}
                onToggle={(path) => {
                  const next = new Set(expandedSet);
                  if (next.has(path)) next.delete(path);
                  else next.add(path);
                  setExpanded(next);
                }}
                onExpandAll={() =>
                  setExpanded(
                    new Set(
                      flatten(currentSegments ?? [])
                        .filter((n) => n.children.length)
                        .map((n) => n.path),
                    ),
                  )
                }
                onCollapseAll={() => setExpanded(new Set())}
                showEmpty={showEmpty}
                onShowEmpty={setShowEmpty}
                query={query}
                onQuery={search}
              />
            )}

            {result && reference && (
              <Inspector
                result={result}
                validation={validation}
                onJump={onJump}
                onEdit={onEdit}
                view={view}
                patient={patient}
                tables={reference.tables}
                messageIndex={index}
                onMessageIndex={(i) => {
                  setMessageIndex(i);
                  setSelection(undefined);
                  setExpanded(null);
                }}
                selected={selection?.path}
                revealSelected={selection?.source !== 'inspector'}
                onSelect={onSelect}
                expanded={expandedSet}
                onToggle={(path) => {
                  const next = new Set(expandedSet);
                  if (next.has(path)) next.delete(path);
                  else next.add(path);
                  setExpanded(next);
                }}
                onExpandAll={() =>
                  setExpanded(
                    new Set(
                      flatten(view?.segments ?? [])
                        .filter((n) => n.children.length)
                        .map((n) => n.path),
                    ),
                  )
                }
                onCollapseAll={() => setExpanded(new Set())}
                showEmpty={showEmpty}
                onShowEmpty={setShowEmpty}
                mode={mode}
                onMode={(m) => {
                  if (m === 'grid') trackUse('grid');
                  setMode(m);
                }}
                query={query}
                onQuery={search}
                onReference={openReference}
              />
            )}
          </>
        )}
      </main>

      {appMode === 'inspect' && <About onReference={() => openReference()} />}

      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl space-y-1 px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
          <p>{t('footer.disclaimer')}</p>
          <p>{t('footer.sources')}</p>
          <p>{t('footer.trademark')}</p>
          {COUNTS_VISITS && <p data-testid="visit-notice">{t('footer.visits')}</p>}
          <p data-testid="app-version">
            Interop Viewer v{__APP_VERSION__} ·{' '}
            <a
              className="underline"
              href="https://github.com/bobvmierlo/HL7-viewer"
              rel="noopener noreferrer"
              target="_blank"
            >
              {t('footer.source')}
            </a>{' '}
            · <Credits />
          </p>
        </div>
      </footer>
    </div>
  );
}
