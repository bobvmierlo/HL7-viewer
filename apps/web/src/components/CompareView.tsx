import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fieldDef, resolveVersion, type Reference } from '@hl7-viewer/hl7v2-defs';
import { getValue, parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { compareInputs, type DiffKind } from '@hl7-viewer/hl7v2-tools';
import { Hl7Editor } from './Hl7Editor';
import { smallButton } from './OutputPanel';

const DATE_TYPES = new Set(['TS', 'DTM', 'DT', 'TM']);

const KIND_CLASS: Record<DiffKind, string> = {
  changed: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  added: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  removed: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200',
};

interface Props {
  a: string;
  b: string;
  onA: (v: string) => void;
  onB: (v: string) => void;
  reference: Reference;
}

const noHover = () => undefined;
const noCursor = () => {};

export function CompareView({ a, b, onA, onB, reference }: Props) {
  const { t } = useTranslation();
  const [ignoreMsh, setIgnoreMsh] = useState(true);
  const [ignoreDates, setIgnoreDates] = useState(false);
  const ra = useMemo(() => parseHl7v2(a), [a]);
  const rb = useMemo(() => parseHl7v2(b), [b]);

  const diff = useMemo(() => {
    if (!ra.messages.length || !rb.messages.length) return null;
    const first = ra.messages[0]!;
    const defs = reference.versions.get(resolveVersion(getValue(first, 'MSH', 12)).version)!;
    return compareInputs(ra, rb, {
      ignoreField: (segment, field) =>
        (ignoreMsh && segment === 'MSH' && (field === 7 || field === 10)) ||
        (ignoreDates && DATE_TYPES.has(fieldDef(defs, segment, field)?.dt ?? '')),
    });
  }, [ra, rb, ignoreMsh, ignoreDates, reference]);

  const defsA = ra.messages[0]
    ? reference.versions.get(resolveVersion(getValue(ra.messages[0], 'MSH', 12)).version)
    : undefined;

  return (
    <div className="space-y-4" data-testid="compare">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="min-w-0 space-y-1">
          <h2 className="font-semibold">{t('compare.a')}</h2>
          <Hl7Editor
            value={a}
            onChange={onA}
            result={ra}
            diagnostics={[]}
            highlight={undefined}
            onCursor={noCursor}
            hoverAt={noHover}
            placeholder={t('input.placeholder')}
            label={t('compare.a')}
            testId="compare-a"
          />
        </section>
        <section className="min-w-0 space-y-1">
          <h2 className="font-semibold">{t('compare.b')}</h2>
          <Hl7Editor
            value={b}
            onChange={onB}
            result={rb}
            diagnostics={[]}
            highlight={undefined}
            onCursor={noCursor}
            hoverAt={noHover}
            placeholder={t('compare.placeholderB')}
            label={t('compare.b')}
            testId="compare-b"
          />
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={ignoreMsh}
            onChange={(e) => setIgnoreMsh(e.target.checked)}
          />
          {t('compare.ignoreMsh')}
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={ignoreDates}
            onChange={(e) => setIgnoreDates(e.target.checked)}
          />
          {t('compare.ignoreDates')}
        </label>
        <button
          type="button"
          className={smallButton}
          onClick={() => {
            onA(b);
            onB(a);
          }}
        >
          {t('compare.swap')}
        </button>
      </div>

      {!diff ? (
        <p className="text-sm text-slate-500">{t('compare.empty')}</p>
      ) : (
        <div className="space-y-4" data-testid="compare-result">
          {(ra.messages.length > 1 || rb.messages.length > 1) && (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('compare.messages', { a: ra.messages.length, b: rb.messages.length })}
            </p>
          )}
          {diff.messages.map((m) => (
            <section
              key={m.index}
              className="rounded-md border border-slate-200 text-sm dark:border-slate-700"
            >
              <h3 className="border-b border-slate-200 px-3 py-2 font-semibold dark:border-slate-700">
                {t('compare.message', { n: m.index + 1 })}:{' '}
                <span className="font-normal" data-testid="compare-summary">
                  {!m.diff
                    ? t('compare.onlyIn', {
                        n: m.index + 1,
                        side: m.onlyIn === 'a' ? t('compare.a') : t('compare.b'),
                      })
                    : m.diff.rows.length === 0
                      ? t('compare.identical', { compared: m.diff.compared })
                      : t('compare.summary', {
                          count: m.diff.rows.length,
                          compared: m.diff.compared,
                        })}
                </span>
              </h3>
              {m.diff && m.diff.rows.length > 0 && (
                <div className="max-h-[60vh] overflow-auto">
                  <table className="w-full text-left" data-testid="compare-rows">
                    <thead className="sticky top-0 bg-white text-xs text-slate-500 uppercase dark:bg-slate-950">
                      <tr>
                        <th className="px-3 py-1">{t('compare.path')}</th>
                        <th className="px-3 py-1">{t('compare.name')}</th>
                        <th className="px-3 py-1">{t('compare.kind')}</th>
                        <th className="px-3 py-1">{t('compare.valueA')}</th>
                        <th className="px-3 py-1">{t('compare.valueB')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.diff.rows.map((r, i) => (
                        <tr
                          key={i}
                          className="border-t border-slate-100 align-top dark:border-slate-800"
                          data-kind={r.kind}
                        >
                          <td className="px-3 py-1 font-mono whitespace-nowrap">{r.path}</td>
                          <td className="px-3 py-1">
                            {r.field && defsA
                              ? (fieldDef(defsA, r.segment, r.field)?.name ?? '')
                              : ''}
                          </td>
                          <td className="px-3 py-1">
                            <span className={`rounded px-1.5 text-xs ${KIND_CLASS[r.kind]}`}>
                              {t(`compare.kinds.${r.kind}`)}
                            </span>
                          </td>
                          <td className="px-3 py-1 font-mono break-all">{r.a ?? ''}</td>
                          <td className="px-3 py-1 font-mono break-all">{r.b ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
