// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { Chess } from 'chess.js';
import type { PieceCode } from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';
import { Chessboard } from '../Board/Chessboard';
import { MoveList } from '../MoveList/MoveList';
import { buildTreeFromPgn } from '../../core/variationTree';

const CODES: PieceCode[] = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];
const assets = Object.fromEntries(CODES.map((c) => [c, `data:image/svg+xml,${c}`])) as PieceAssetMap;

afterEach(() => cleanup());

describe('Chessboard', () => {
  it('renders all pieces and keeps the moved piece mounted so it can slide', () => {
    const start = new Chess();
    const { container, rerender } = render(<Chessboard fen={start.fen()} assets={assets} />);
    const pieces = container.querySelectorAll('.board-piece');
    expect(pieces.length).toBe(32);
    const e2Pawn = Array.from(pieces).find((el) => el.getAttribute('style')?.includes('translate3d(400%, 600%'))!;
    expect(e2Pawn).toBeTruthy();

    start.move('e4');
    rerender(<Chessboard fen={start.fen()} assets={assets} lastMove={{ from: 'e2', to: 'e4' }} />);
    // Same DOM node, new transform: the CSS transition animates it
    expect(e2Pawn.isConnected).toBe(true);
    expect(e2Pawn.getAttribute('style')).toContain('translate3d(400%, 400%');
  });

  it('fades out captured pieces', () => {
    const c = new Chess();
    for (const m of ['e4', 'd5']) c.move(m);
    const { container, rerender } = render(<Chessboard fen={c.fen()} assets={assets} />);
    c.move('exd5');
    rerender(<Chessboard fen={c.fen()} assets={assets} lastMove={{ from: 'e4', to: 'd5' }} />);
    expect(container.querySelectorAll('.board-piece.is-captured').length).toBe(1);
    expect(container.querySelectorAll('.board-piece:not(.is-captured)').length).toBe(31);
  });

  it('shows inside-square coordinates and flips them', () => {
    const { container, rerender } = render(<Chessboard fen={new Chess().fen()} assets={assets} />);
    const firstRank = () => container.querySelector('.board-coord.is-rank')?.textContent;
    expect(firstRank()).toBe('8');
    rerender(<Chessboard fen={new Chess().fen()} assets={assets} flipped />);
    expect(firstRank()).toBe('1');
  });
});

describe('MoveList', () => {
  it('renders nested variations with promote and delete controls', () => {
    const tree = buildTreeFromPgn('1. e4 e5 (1... c5 2. Nf3 (2. c3)) 2. Nf3 *')!;
    const promoted: string[] = [];
    const { getAllByTitle, getByText } = render(
      <MoveList
        tree={tree}
        currentNodeId={tree.rootId}
        onSelectNode={() => {}}
        onDeleteVariation={() => {}}
        onPromoteVariation={(id) => promoted.push(id)}
      />,
    );
    expect(getByText(/1\.\.\. c5/)).toBeTruthy();
    expect(getByText(/2\. c3/)).toBeTruthy();
    expect(getAllByTitle('Delete variation').length).toBe(2);
    fireEvent.click(getAllByTitle('Promote variation')[0]);
    expect(tree.nodes[promoted[0]].san).toBe('c5');
  });
});
