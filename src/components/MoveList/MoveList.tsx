import { Fragment, useEffect, useRef } from 'react';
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

export function MoveList({
  tree,
  currentNodeId,
  classificationsByPly,
  autoScroll = true,
  onSelectNode,
  onDeleteVariation,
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

  // Pair mainline into full-move rows (white, black)
  const rows: Array<{ moveNumber: number; white?: MoveNode; black?: MoveNode; variations: MoveNode[][] }> = [];
  for (let i = 0; i < mainLine.length; i += 2) {
    const w = mainLine[i];
    const b = mainLine[i + 1];
    const vars: MoveNode[][] = [];

    // Check side branches attached to parent of w (alternative white moves)
    const wParent = w?.parentId ? tree.nodes[w.parentId] : undefined;
    if (wParent && wParent.children.length > 1) {
      for (let v = 1; v < wParent.children.length; v++) {
        vars.push(flattenVariation(tree, wParent.children[v]));
      }
    }
    // Check side branches attached to w (alternative black moves)
    if (w && w.children.length > 1) {
      for (let v = 1; v < w.children.length; v++) {
        vars.push(flattenVariation(tree, w.children[v]));
      }
    }
    rows.push({
      moveNumber: w ? w.moveNumber : b.moveNumber,
      white: w,
      black: b,
      variations: vars,
    });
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
      >
        {showInline && <ClassificationBadge classification={cls} size={15} />}
        <span className="move-san-text" style={textColor && !isActive ? { color: textColor } : undefined}>
          {node.san}
        </span>
      </button>
    );
  };

  return (
    <div className="move-list" role="region" aria-label="Move list">
      {rows.map((row) => (
        <Fragment key={row.moveNumber}>
          <div className="move-row">
            <span className="move-num">{row.moveNumber}.</span>
            {row.white ? renderMoveBtn(row.white) : <span />}
            {row.black ? renderMoveBtn(row.black) : <span />}
          </div>
          {row.variations.map((vLine) => (
            <div key={vLine[0].id} className="move-variation-row">
              {vLine.map((vn, idx) => (
                <button
                  key={vn.id}
                  ref={vn.id === currentNodeId ? activeRef : undefined}
                  type="button"
                  className={`var-move-btn ${vn.id === currentNodeId ? 'is-active' : ''}`}
                  onClick={() => onSelectNode(vn.id)}
                >
                  {vn.color === 'w'
                    ? `${vn.moveNumber}. `
                    : idx === 0
                    ? `${vn.moveNumber}... `
                    : ''}
                  {vn.san}
                </button>
              ))}
              {onDeleteVariation && (
                <button
                  type="button"
                  className="var-delete-btn"
                  onClick={() => onDeleteVariation(vLine[0].id)}
                  title="Delete variation"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  );
}
