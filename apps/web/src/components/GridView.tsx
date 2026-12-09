import { useTranslation } from 'react-i18next';
import type { TreeNode } from '../model';

interface Props {
  segments: TreeNode[];
  selected: string | undefined;
  showEmpty: boolean;
  onSelect: (node: TreeNode) => void;
}

/** One row per field, grouped by segment: a compact overview like a spreadsheet. */
export function GridView({ segments, selected, showEmpty, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <table className="w-full border-collapse text-left text-sm" data-testid="grid">
      <thead className="sticky top-0 bg-white text-xs text-slate-500 uppercase dark:bg-slate-950">
        <tr>
          <th className="px-2 py-1">{t('grid.position')}</th>
          <th className="px-2 py-1">{t('grid.name')}</th>
          <th className="px-2 py-1">{t('grid.datatype')}</th>
          <th className="px-2 py-1">{t('grid.opt')}</th>
          <th className="px-2 py-1">{t('grid.value')}</th>
        </tr>
      </thead>
      {segments.map((seg) => (
        <tbody key={seg.path}>
          <tr
            className={`cursor-pointer bg-slate-100 font-semibold dark:bg-slate-800 ${selected === seg.path ? 'outline outline-2 outline-teal-600' : ''}`}
            onClick={() => onSelect(seg)}
            data-path={seg.path}
          >
            <td className="px-2 py-1 font-mono text-teal-800 dark:text-teal-300">{seg.path}</td>
            <td className="px-2 py-1" colSpan={4}>
              {seg.name || (seg.label.startsWith('Z') ? t('tree.zSegment') : t('tree.unknown'))}
            </td>
          </tr>
          {seg.children
            .filter((f) => showEmpty || f.raw !== '')
            .map((f) => (
              <tr
                key={f.path}
                data-path={f.path}
                onClick={() => onSelect(f)}
                className={`cursor-pointer border-b border-slate-100 align-top dark:border-slate-800 ${
                  selected === f.path
                    ? 'bg-teal-100 dark:bg-teal-900/50'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <td className="px-2 py-1 font-mono whitespace-nowrap text-slate-500">{f.path}</td>
                <td className="px-2 py-1">
                  {f.name}
                  {f.undefinedInStandard && (
                    <span className="ml-1 text-xs text-amber-700">({t('tree.notInStandard')})</span>
                  )}
                </td>
                <td className="px-2 py-1 font-mono text-xs">{f.dt}</td>
                <td className="px-2 py-1 font-mono text-xs">{f.def?.opt}</td>
                <td className="px-2 py-1 font-mono break-all">
                  {f.raw === '' ? (
                    <span className="font-sans text-slate-400 italic">{t('tree.empty')}</span>
                  ) : (
                    f.value
                  )}
                  {f.meaning && (
                    <span className="ml-2 rounded bg-sky-100 px-1.5 font-sans text-xs text-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                      {f.meaning}
                    </span>
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      ))}
    </table>
  );
}
