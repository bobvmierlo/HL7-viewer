import { useTranslation } from 'react-i18next';
import type { Severity } from '@hl7-viewer/core';
import type { TreeNode } from '../model';
import { SeverityDot } from './SeverityDot';

interface Props {
  results: TreeNode[];
  severities: Map<string, Severity>;
  selected: string | undefined;
  onSelect: (node: TreeNode) => void;
}

export function SearchResults({ results, severities, selected, onSelect }: Props) {
  const { t } = useTranslation();
  if (!results.length) return <p className="p-2 text-sm text-slate-500">{t('search.none')}</p>;
  return (
    <ul className="text-sm" data-testid="search-results">
      {results.map((n) => (
        <li key={n.path}>
          <button
            type="button"
            data-path={n.path}
            onClick={() => onSelect(n)}
            className={`flex w-full items-baseline gap-2 rounded px-2 py-0.5 text-left ${
              selected === n.path
                ? 'bg-teal-100 dark:bg-teal-900/50'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SeverityDot severity={severities.get(n.path)} />
            <span className="shrink-0 font-mono text-slate-500">{n.path}</span>
            <span className="shrink-0">{n.name}</span>
            <span className="min-w-0 truncate font-mono">
              {n.kind === 'segment' ? n.doc?.summary : n.value}
            </span>
            {n.meaning && (
              <span className="shrink-0 rounded bg-sky-100 px-1.5 text-xs text-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                {n.meaning}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
