import { revealInContainer } from '../scroll';
import { useTranslation } from 'react-i18next';
import type { Severity } from '@hl7-viewer/core';
import type { TreeNode } from '../model';
import { SeverityDot } from './SeverityDot';

interface Props {
  nodes: TreeNode[];
  expanded: Set<string>;
  selected: string | undefined;
  revealSelected: boolean;
  severities: Map<string, Severity>;
  showEmpty: boolean;
  onToggle: (path: string) => void;
  onSelect: (node: TreeNode) => void;
}

// Static class names (Tailwind) instead of inline styles, for the CSP.
const INDENT = [
  'pl-1',
  'pl-5',
  'pl-9',
  'pl-13',
  'pl-17',
  'pl-21',
  'pl-25',
  'pl-29',
  'pl-33',
  'pl-37',
  'pl-41',
];

export function Tree(props: Props) {
  return (
    <ul role="tree" className="font-mono text-sm" data-testid="tree">
      {props.nodes.map((n) => (
        <TreeItem key={n.path} node={n} depth={0} {...props} />
      ))}
    </ul>
  );
}

function TreeItem({
  node,
  depth,
  expanded,
  selected,
  revealSelected,
  severities,
  showEmpty,
  onToggle,
  onSelect,
}: Props & { node: TreeNode; depth: number }) {
  const { t } = useTranslation();
  // An empty value has nothing to drill into, even when its datatype has components.
  const isEmpty = node.kind !== 'segment' && node.raw === '';
  const severity = severities.get(node.path);
  if (isEmpty && !showEmpty && node.kind === 'field' && !severity) return null;

  const open = expanded.has(node.path);
  const hasChildren = node.children.length > 0 && !isEmpty;
  const isSelected = selected === node.path;
  const indent = INDENT[Math.min(depth, INDENT.length - 1)];
  const isZ = !node.display && node.kind === 'segment' && node.label.startsWith('Z');

  return (
    <li role="treeitem" aria-expanded={hasChildren ? open : undefined} aria-selected={isSelected}>
      <div
        className={`flex cursor-pointer items-baseline gap-2 rounded py-0.5 pr-2 ${indent} ${
          isSelected
            ? 'bg-teal-100 dark:bg-teal-900/50'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        data-path={node.path}
        ref={
          isSelected && revealSelected
            ? (el) => {
                if (el) revealInContainer(el);
              }
            : undefined
        }
        onClick={() => {
          onSelect(node);
          if (hasChildren && !open) onToggle(node.path);
        }}
      >
        <button
          type="button"
          aria-label={node.path}
          tabIndex={-1}
          className={`w-3 shrink-0 text-xs text-slate-400 ${hasChildren ? '' : 'invisible'}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(node.path);
          }}
        >
          {open ? '▾' : '▸'}
        </button>
        <SeverityDot severity={severity} />
        <span
          className={`shrink-0 ${node.kind === 'segment' ? 'font-bold text-teal-800 dark:text-teal-300' : 'text-slate-500'}`}
        >
          {node.display ??
            (node.kind === 'segment' ? node.path : node.path.slice(node.path.indexOf('-')))}
        </span>
        <span className="shrink-0 font-sans text-slate-700 dark:text-slate-300">
          {node.name ||
            (isZ
              ? t('tree.zSegment')
              : node.kind === 'segment' && !node.display
                ? t('tree.unknown')
                : '')}
          {node.undefinedInStandard && (
            <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">
              ({t('tree.notInStandard')})
            </span>
          )}
          {node.group && (
            <span
              className="ml-2 rounded bg-slate-100 px-1 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              title={t('edi.group')}
            >
              {t('edi.groupShort', { group: node.group })}
            </span>
          )}
        </span>
        {node.doc?.summary && (
          <span className="min-w-0 truncate text-slate-500">{node.doc.summary}</span>
        )}
        {node.kind !== 'segment' && (
          <span className="min-w-0 truncate">
            {isEmpty ? (
              <span className="text-slate-400 italic">{t('tree.empty')}</span>
            ) : (
              <span className="text-slate-900 dark:text-slate-100">{node.value}</span>
            )}
            {node.meaning && (
              <span className="ml-2 rounded bg-sky-100 px-1.5 font-sans text-xs text-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                {node.meaning}
              </span>
            )}
          </span>
        )}
      </div>
      {hasChildren && open && (
        <ul role="group">
          {node.children.map((c) => (
            <TreeItem
              key={c.path}
              node={c}
              depth={depth + 1}
              expanded={expanded}
              selected={selected}
              revealSelected={revealSelected}
              severities={severities}
              showEmpty={showEmpty}
              onToggle={onToggle}
              onSelect={onSelect}
              nodes={[]}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
