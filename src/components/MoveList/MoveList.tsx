import { Fragment, useEffect, useRef, type ReactElement } from 'react';
import type { MoveClassification } from '../../core/chessTypes';
import type { MoveNode, MoveTree } from '../../core/variationTree';
import { getMainLine } from '../../core/variationTree';
import { ClassificationBadge, CLASSIFICATION_META } from '../../assets/badges/ClassificationBadge';
import './MoveList.css';

interface MoveListProps {
  tree: MoveTree;
  currentNodeId: string;
  classificationsByPly?: Map<number, MoveClassification>;
  autoScroll?: boolean;
  onSelectNode: (nodeId: string) => void;
  onDeleteVariation?: (nodeId: string) => void;
  onPromoteVariation?: (nodeId: string) => void;
}

const INLINE_BADGE_SET = new Set<MoveClassification>([
  'brilliant',
  'great',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

function flattenVariation(tree: MoveTree, startId: string): MoveNode[] {
  const out: MoveNode[] = [];
  let cur: MoveNode | undefined = tree.nodes[startId];
  while (cur) {
    out.push(cur);
    cur = cur.children[0] ? tree.nodes[cur.children[0]] : undefined;
  }
  return out;
}

/** Alternatives to `node` (its siblings after the first child of its parent). */
function alternativesTo(tree: MoveTree, node: MoveNode): string[] {
  const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
  if (!parent || parent.children[0] !== node.id) return [];
  return parent.children.slice(1);
}

export function MoveList({
  tree,
  currentNodeId,
  classificationsByPly,
  autoScroll = true,
  onSelectNode,
  onDeleteVariation,
  onPromoteVariation,
}: MoveListProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const mainLine = getMainLine(tree);

  useEffect(() => {
    if (autoScroll && activeRef.current) {
      activeRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentNodeId, autoScroll]);

  if (mainLine.length === 0) {
    return (
      <div className="move-list-empty">
        Make a move on the board or import a PGN / Chess.com game to begin analyzing.
      </div>
    );
  }

  // Pair mainline into full-move rows (white, black); a game may start with Black to move
  const rows: Array<{ moveNumber: number; white?: MoveNode; black?: MoveNode; variationStarts: string[] }> = [];
  for (const node of mainLine) {
    const last = rows[rows.length - 1];
    if (node.color === 'w' || !last || last.black || last.moveNumber !== node.moveNumber) {
      rows.push({ moveNumber: node.moveNumber, variationStarts: [] });
    }
    const row = rows[rows.length - 1];
    if (node.color === 'w') row.white = node;
    else row.black = node;
    row.variationStarts.push(...alternativesTo(tree, node));
  }

  const renderMoveBtn = (node: MoveNode) => {
    const cls = classificationsByPly?.get(node.ply);
    const showInline = cls && INLINE_BADGE_SET.has(cls);
    const isActive = node.id === currentNodeId;
    const textColor = showInline ? CLASSIFICATION_META[cls].color : undefined;

    return (
      <button
        ref={isActive ? activeRef : undefined}
        type="button"
        className={`move-cell ${isActive ? 'is-active' : ''}`}
        onClick={() => onSelectNode(node.id)}
        title={node.comment}
      >
        {showInline && <ClassificationBadge classification={cls} size={15} />}
        <span className="move-san-text" style={textColor && !isActive ? { color: textColor } : undefined}>
          {node.san}
        </span>
      </button>
    );
  };

  const renderVariation = (startId: string, depth: number): ReactElement => {
    const line = flattenVariation(tree, startId);
    const nested = line.flatMap((vn, idx) => (idx === 0 ? [] : alternativesTo(tree, vn)));
    return (
      <Fragment key={startId}>
        <div className="move-variation-row" style={depth > 0 ? { marginLeft: 14 * depth } : undefined}>
          {line.map((vn, idx) => (
            <button
              key={vn.id}
              ref={vn.id === currentNodeId ? activeRef : undefined}
              type="button"
              className={`var-move-btn ${vn.id === currentNodeId ? 'is-active' : ''}`}
              onClick={() => onSelectNode(vn.id)}
              title={vn.comment}
            >
              {vn.color === 'w' ? `${vn.moveNumber}. ` : idx === 0 ? `${vn.moveNumber}... ` : ''}
              {vn.san}
            </button>
          ))}
          {onPromoteVariation && (
            <button
              type="button"
              className="var-delete-btn"
              onClick={() => onPromoteVariation(startId)}
              title="Promote variation"
              aria-label="Promote variation"
            >
              ↑
            </button>
          )}
          {onDeleteVariation && (
            <button
              type="button"
              className="var-delete-btn"
              onClick={() => onDeleteVariation(startId)}
              title="Delete variation"
              aria-label="Delete variation"
            >
              ×
            </button>
          )}
        </div>
        {nested.map((id) => renderVariation(id, depth + 1))}
      </Fragment>
    );
  };

  return (
    <div className="move-list" role="region" aria-label="Move list">
      {rows.map((row, i) => (
        <Fragment key={`${row.moveNumber}-${i}`}>
          <div className="move-row">
            <span className="move-num">{row.moveNumber}.</span>
            {row.white ? renderMoveBtn(row.white) : <span className="move-cell">…</span>}
            {row.black ? renderMoveBtn(row.black) : <span />}
          </div>
          {row.variationStarts.map((id) => renderVariation(id, 0))}
        </Fragment>
      ))}
    </div>
  );
}
