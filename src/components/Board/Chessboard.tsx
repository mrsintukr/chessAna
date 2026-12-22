import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  ArrowColor,
  BoardArrow,
  Color,
  MoveClassification,
  PieceCode,
  SquareHighlight,
} from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';
import { ClassificationBadge } from '../../assets/badges/ClassificationBadge';
import { ArrowOverlay } from './ArrowOverlay';
import { PromotionPicker } from './PromotionPicker';
import './Board.css';

export interface BoardBadge {
  square: string;
  classification: MoveClassification | 'correct' | 'wrong';
}

interface ChessboardProps {
  fen: string;
  flipped?: boolean;
  assets: PieceAssetMap;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  animationSpeed?: 'fast' | 'normal' | 'off';
  lastMove?: { from: string; to: string } | null;
  engineArrows?: BoardArrow[];
  hintSquare?: string | null;
  badge?: BoardBadge | null;
  shakeKey?: number;
  onMove?: (move: { from: string; to: string; promotion?: string }) => boolean;
}

interface DragState {
  from: Square;
  pieceCode: PieceCode;
  x: number;
  y: number;
  hoverSquare: Square | null;
  pointerId: number;
  startedMoving: boolean;
  startX: number;
  startY: number;
}

interface ArrowDraft {
  from: Square;
  to: Square;
  color: ArrowColor;
}

function coordsToSquare(col: number, row: number, flipped: boolean): Square {
  const file = flipped ? 7 - col : col;
  const rank = flipped ? row : 7 - row;
  return `${String.fromCharCode(97 + file)}${rank + 1}` as Square;
}

function squareToGrid(square: string, flipped: boolean): { col: number; row: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return {
    col: flipped ? 7 - file : file,
    row: flipped ? rank : 7 - rank,
  };
}

function eventArrowColor(e: React.PointerEvent): ArrowColor {
  if (e.shiftKey) return 'green';
  if (e.ctrlKey || e.metaKey) return 'red';
  if (e.altKey) return 'blue';
  return 'orange';
}

function parseFenPieces(fen: string): Array<{ id: string; square: Square; code: PieceCode; col: number; row: number }> {
  const placement = fen.split(' ')[0];
  const rows = placement.split('/');
  const out: Array<{ id: string; square: Square; code: PieceCode; col: number; row: number }> = [];
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) {
        f += Number(ch);
      } else {
        const isWhite = ch === ch.toUpperCase();
        const code = `${isWhite ? 'w' : 'b'}${ch.toUpperCase()}` as PieceCode;
        const square = `${String.fromCharCode(97 + f)}${8 - r}` as Square;
        out.push({ id: `${square}-${code}`, square, code, col: f, row: r });
        f += 1;
      }
    }
  }
  return out;
}

interface TrackedPiece {
  id: string;
  square: Square;
  code: PieceCode;
}

let pieceSeq = 0;

function squareDistance(a: string, b: string): number {
  return Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
}

/**
 * Give pieces stable identities across positions so a moved piece keeps its React key
 * and slides via CSS transform instead of being re-mounted on the destination square.
 */
function trackPieces(
  prev: TrackedPiece[],
  next: Array<{ square: Square; code: PieceCode }>,
  lastMove: { from: string; to: string } | null,
): { pieces: TrackedPiece[]; captured: TrackedPiece[] } {
  const unmatchedPrev = new Set(prev.map((_, i) => i));
  const result: Array<TrackedPiece | null> = next.map(() => null);

  // 1. Pieces that did not move
  next.forEach((p, ni) => {
    const pi = prev.findIndex((q, i) => unmatchedPrev.has(i) && q.square === p.square && q.code === p.code);
    if (pi >= 0) {
      unmatchedPrev.delete(pi);
      result[ni] = { ...prev[pi] };
    }
  });

  // 2. Moved pieces: prefer the last-move squares, then the nearest piece of the same kind
  next.forEach((p, ni) => {
    if (result[ni]) return;
    let best = -1;
    let bestDist = Infinity;
    prev.forEach((q, i) => {
      if (!unmatchedPrev.has(i) || q.code !== p.code) return;
      const d = lastMove && q.square === lastMove.from && p.square === lastMove.to ? -1 : squareDistance(q.square, p.square);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    if (best >= 0) {
      unmatchedPrev.delete(best);
      result[ni] = { id: prev[best].id, square: p.square, code: p.code };
    } else {
      pieceSeq += 1;
      result[ni] = { id: `pc${pieceSeq}`, square: p.square, code: p.code };
    }
  });

  return {
    pieces: result as TrackedPiece[],
    captured: prev.filter((_, i) => unmatchedPrev.has(i)),
  };
}

export function Chessboard({
  fen,
  flipped = false,
  assets,
  interactive = true,
  allowedColor = 'both',
  showCoordinates = true,
  showLegalMoves = true,
  animationSpeed = 'normal',
  lastMove = null,
  engineArrows = [],
  hintSquare = null,
  badge = null,
  shakeKey = 0,
  onMove,
}: ChessboardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<SquareHighlight[]>([]);
  const [arrowDraft, setArrowDraft] = useState<ArrowDraft | null>(null);
  const [promoPending, setPromoPending] = useState<{ from: Square; to: Square; color: Color } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const trackedRef = useRef<TrackedPiece[]>([]);
  const droppedSquareRef = useRef<string | null>(null);
  const tracked = useMemo(
    () => trackPieces(trackedRef.current, parseFenPieces(fen), lastMove),
    // Recompute only when the position changes (lastMove is read as a hint)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen],
  );
  const pieces = tracked.pieces;
  const droppedSquare = droppedSquareRef.current;
  useEffect(() => {
    trackedRef.current = tracked.pieces;
    droppedSquareRef.current = null;
  }, [tracked]);

  const kingInCheckSquare = useMemo<Square | null>(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === turn) {
          return cell.square;
        }
      }
    }
    return null;
  }, [chess]);

  const legalTargets = useMemo(() => {
    const src = dragState?.from || selectedSquare;
    if (!src || !interactive || !showLegalMoves) return new Map<Square, boolean>();
    const map = new Map<Square, boolean>();
    try {
      const moves = chess.moves({ square: src, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured));
      }
    } catch {
      // ignore invalid square
    }
    return map;
  }, [chess, selectedSquare, dragState?.from, interactive, showLegalMoves]);

  const canMovePiece = (pieceCode: PieceCode): boolean => {
    if (!interactive) return false;
    const pColor = pieceCode[0] as Color;
    if (pColor !== chess.turn()) return false;
    if (allowedColor !== 'both' && pColor !== allowedColor) return false;
    return true;
  };

  const getSquareFromPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const rx = clientX - rect.left;
    const ry = clientY - rect.top;
    if (rx < 0 || ry < 0 || rx >= rect.width || ry >= rect.height) return null;
    const col = Math.floor((rx / rect.width) * 8);
    const row = Math.floor((ry / rect.height) * 8);
    return coordsToSquare(col, row, flipped);
  };

  const attemptMove = (from: Square, to: Square) => {
    if (from === to) return false;
    const piece = chess.get(from);
    if (!piece) return false;
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return false;

    const isPromotion = legal.some((m) => Boolean(m.promotion));
    if (isPromotion) {
      setPromoPending({ from, to, color: piece.color });
      setSelectedSquare(null);
      return true;
    }

    const ok = onMove?.({ from, to }) ?? false;
    if (ok) {
      setSelectedSquare(null);
      setUserArrows([]);
      setUserHighlights([]);
    }
    return ok;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (promoPending) return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    // Right-click starts drawing arrow or toggling square highlight
    if (e.button === 2) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setArrowDraft({ from: sq, to: sq, color: eventArrowColor(e) });
      return;
    }

    if (e.button !== 0) return;

    // Left-click clears user drawings
    if (userArrows.length > 0 || userHighlights.length > 0) {
      setUserArrows([]);
      setUserHighlights([]);
    }

    const piece = chess.get(sq);
    const pieceCode = piece ? (`${piece.color}${piece.type.toUpperCase()}` as PieceCode) : null;

    // If a piece is already selected and user clicks a legal destination, move immediately
    if (selectedSquare && selectedSquare !== sq) {
      if (attemptMove(selectedSquare, sq)) {
        return;
      }
    }

    if (pieceCode && canMovePiece(pieceCode)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setSelectedSquare(sq);
      setDragState({
        from: sq,
        pieceCode,
        x: e.clientX,
        y: e.clientY,
        hoverSquare: sq,
        pointerId: e.pointerId,
        startedMoving: false,
        startX: e.clientX,
        startY: e.clientY,
      });
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (arrowDraft) {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      if (sq && sq !== arrowDraft.to) {
        setArrowDraft({ ...arrowDraft, to: sq });
      }
      return;
    }

    if (dragState && dragState.pointerId === e.pointerId) {
      const movedDist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      setDragState({
        ...dragState,
        x: e.clientX,
        y: e.clientY,
        hoverSquare: getSquareFromPoint(e.clientX, e.clientY),
        startedMoving: dragState.startedMoving || movedDist > 4,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (arrowDraft) {
      const endSq = getSquareFromPoint(e.clientX, e.clientY) || arrowDraft.to;
      if (endSq === arrowDraft.from) {
        setUserHighlights((prev) => {
          const exists = prev.findIndex((h) => h.square === endSq && h.color === arrowDraft.color);
          if (exists >= 0) return prev.filter((_, i) => i !== exists);
          return [...prev.filter((h) => h.square !== endSq), { square: endSq, color: arrowDraft.color }];
        });
      } else {
        setUserArrows((prev) => {
          const exists = prev.findIndex((a) => a.from === arrowDraft.from && a.to === endSq);
          if (exists >= 0) return prev.filter((_, i) => i !== exists);
          return [...prev, { from: arrowDraft.from, to: endSq, color: arrowDraft.color, kind: 'user' }];
        });
      }
      setArrowDraft(null);
      return;
    }

    if (dragState && dragState.pointerId === e.pointerId) {
      const dropSq = getSquareFromPoint(e.clientX, e.clientY);
      const fromSq = dragState.from;
      const didDrag = dragState.startedMoving;
      setDragState(null);

      if (didDrag && dropSq && dropSq !== fromSq) {
        droppedSquareRef.current = dropSq;
        if (!attemptMove(fromSq, dropSq)) droppedSquareRef.current = null;
      }
    }
  };

  const allArrows: BoardArrow[] = useMemo(() => {
    const out: BoardArrow[] = [...engineArrows, ...userArrows];
    if (arrowDraft && arrowDraft.from !== arrowDraft.to) {
      out.push({ from: arrowDraft.from, to: arrowDraft.to, color: arrowDraft.color, kind: 'user' });
    }
    return out;
  }, [engineArrows, userArrows, arrowDraft]);

  const highlightMap = useMemo(() => {
    const map = new Map<string, ArrowColor>();
    for (const h of userHighlights) map.set(h.square, h.color);
    return map;
  }, [userHighlights]);

  const boardSizePx = boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 70;
  const durMs = animationSpeed === 'off' ? 0 : animationSpeed === 'fast' ? 85 : 140;

  return (
    <div
      key={shakeKey}
      ref={boardRef}
      className={`chessboard-root ${shakeKey > 0 ? 'is-shaking' : ''}`}
      style={{ ['--dur-piece' as string]: `${durMs}ms` }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="chessboard-surface">
        {Array.from({ length: 64 }, (_, i) => {
          const row = Math.floor(i / 8);
          const col = i % 8;
          const sq = coordsToSquare(col, row, flipped);
          const isLight = (row + col) % 2 === 0;
          const isLastMove = lastMove && (sq === lastMove.from || sq === lastMove.to);
          const isSelected = selectedSquare === sq;
          const isCheck = kingInCheckSquare === sq;
          const isLegal = legalTargets.has(sq);
          const isCapture = legalTargets.get(sq) === true;
          const isDragOver = dragState?.startedMoving && dragState.hoverSquare === sq;
          const hlColor = highlightMap.get(sq);
          const isHint = hintSquare === sq;

          return (
            <div
              key={sq}
              data-square={sq}
              className={[
                'board-square',
                isLight ? 'is-light' : 'is-dark',
                isLastMove ? 'is-last-move' : '',
                isSelected ? 'is-selected' : '',
                isCheck ? 'is-check' : '',
                isDragOver ? 'is-drag-over' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {hlColor && <div className={`board-square-highlight color-${hlColor}`} />}
              {isHint && <div className="board-square-hint" />}

              {showCoordinates && col === 0 && (
                <span className="board-coord is-rank">{sq[1]}</span>
              )}
              {showCoordinates && row === 7 && (
                <span className="board-coord is-file">{sq[0]}</span>
              )}

              {isLegal && !isCapture && <span className="legal-dot" />}
              {isLegal && isCapture && <span className="legal-ring" />}
            </div>
          );
        })}
      </div>

      {/* Pieces Layer */}
      <div className="board-pieces-layer">
        {tracked.captured.map((p) => {
          const { col, row } = squareToGrid(p.square, flipped);
          return (
            <div
              key={`cap-${p.id}`}
              className="board-piece no-anim is-captured"
              style={{ transform: `translate3d(${col * 100}%, ${row * 100}%, 0)` }}
            >
              <img src={assets[p.code]} alt="" draggable={false} />
            </div>
          );
        })}
        {pieces.map((p) => {
          const { col, row } = squareToGrid(p.square, flipped);
          const isBeingDragged = dragState?.startedMoving && dragState.from === p.square;
          const instant = animationSpeed === 'off' || (droppedSquare !== null && p.square === droppedSquare);
          return (
            <div
              key={p.id}
              className={`board-piece ${instant ? 'no-anim' : ''} ${isBeingDragged ? 'is-ghost' : ''}`}
              style={{
                transform: `translate3d(${col * 100}%, ${row * 100}%, 0)`,
              }}
            >
              <img src={assets[p.code]} alt={p.code} draggable={false} />
            </div>
          );
        })}
      </div>

      {/* Tapered SVG Arrows */}
      <ArrowOverlay arrows={allArrows} flipped={flipped} />

      {/* Move Classification Corner Badge */}
      {badge && (
        <div className="board-badge-layer">
          {(() => {
            const { col, row } = squareToGrid(badge.square, flipped);
            return (
              <div
                key={`${badge.square}-${badge.classification}`}
                className="board-square-badge"
                style={{
                  left: `${(col + 0.92) * 12.5}%`,
                  top: `${(row + 0.08) * 12.5}%`,
                }}
              >
                <ClassificationBadge classification={badge.classification} size={26} />
              </div>
            );
          })()}
        </div>
      )}

      {/* Pointer Interaction Capture Layer */}
      <div
        className={`board-hit-layer ${dragState?.startedMoving ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          setDragState(null);
          setArrowDraft(null);
        }}
      />

      {/* Vertical Anchored Promotion Picker */}
      {promoPending && (
        <PromotionPicker
          square={promoPending.to}
          color={promoPending.color}
          flipped={flipped}
          assets={assets}
          onSelect={(piece) => {
            const { from, to } = promoPending;
            setPromoPending(null);
            onMove?.({ from, to, promotion: piece });
          }}
          onCancel={() => setPromoPending(null)}
        />
      )}

      {/* Dragged Piece Sprite */}
      {dragState && dragState.startedMoving && (
        <div
          className="board-drag-piece"
          style={{
            left: dragState.x,
            top: dragState.y,
            width: boardSizePx * 1.05,
            height: boardSizePx * 1.05,
          }}
        >
          <img src={assets[dragState.pieceCode]} alt={dragState.pieceCode} draggable={false} />
        </div>
      )}
    </div>
  );
}
