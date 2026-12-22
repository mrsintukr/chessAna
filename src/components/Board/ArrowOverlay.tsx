import type { ArrowColor, BoardArrow } from '../../core/chessTypes';

const ARROW_FILL: Record<ArrowColor, string> = {
  orange: 'rgba(255, 170, 0, 0.84)',
  green: 'rgba(129, 182, 76, 0.88)',
  red: 'rgba(235, 97, 80, 0.85)',
  blue: 'rgba(82, 176, 220, 0.85)',
  teal: 'rgba(38, 194, 163, 0.88)',
};

function squareCenter(square: string, flipped: boolean): { x: number; y: number } {
  const file = square.charCodeAt(0) - 97; // 0..7
  const rank = Number(square[1]) - 1; // 0..7
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function buildArrowPolygon(x1: number, y1: number, x2: number, y2: number, isKnight = false): string {
  // Subtle L-shape bend for knight moves just like Chess.com
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';

  const shaftW = 19;
  const headW = 46;
  const headLen = 44;
  const startInset = 24;

  if (isKnight && Math.abs(Math.abs(dx) - 200) < 1 && Math.abs(Math.abs(dy) - 100) < 1) {
    // Horizontal then vertical
    const cornerX = x2;
    const cornerY = y1;
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const half = shaftW / 2;
    const hHalf = headW / 2;
    return [
      `${x1 + sx * startInset},${y1 - half}`,
      `${cornerX + sx * half},${y1 - half}`,
      `${cornerX + sx * half},${y2 - sy * headLen}`,
      `${cornerX + sx * hHalf},${y2 - sy * headLen}`,
      `${x2},${y2}`,
      `${cornerX - sx * hHalf},${y2 - sy * headLen}`,
      `${cornerX - sx * half},${y2 - sy * headLen}`,
      `${cornerX - sx * half},${cornerY + half}`,
      `${x1 + sx * startInset},${y1 + half}`,
    ].join(' ');
  }

  if (isKnight && Math.abs(Math.abs(dy) - 200) < 1 && Math.abs(Math.abs(dx) - 100) < 1) {
    // Vertical then horizontal
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const half = shaftW / 2;
    const hHalf = headW / 2;
    return [
      `${x1 - half},${y1 + sy * startInset}`,
      `${x1 - half},${y2 + sy * half}`,
      `${x2 - sx * headLen},${y2 + sy * half}`,
      `${x2 - sx * headLen},${y2 + sy * hHalf}`,
      `${x2},${y2}`,
      `${x2 - sx * headLen},${y2 - sy * hHalf}`,
      `${x2 - sx * headLen},${y2 - sy * half}`,
      `${x1 + half},${y2 - sy * half}`,
      `${x1 + half},${y1 + sy * startInset}`,
    ].join(' ');
  }

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const baseX = x1 + ux * startInset;
  const baseY = y1 + uy * startInset;
  const neckX = x2 - ux * headLen;
  const neckY = y2 - uy * headLen;

  const halfS = shaftW / 2;
  const halfH = headW / 2;

  return [
    `${baseX + px * halfS},${baseY + py * halfS}`,
    `${neckX + px * halfS},${neckY + py * halfS}`,
    `${neckX + px * halfH},${neckY + py * halfH}`,
    `${x2},${y2}`,
    `${neckX - px * halfH},${neckY - py * halfH}`,
    `${neckX - px * halfS},${neckY - py * halfS}`,
    `${baseX - px * halfS},${baseY - py * halfS}`,
  ].join(' ');
}

interface ArrowOverlayProps {
  arrows: BoardArrow[];
  flipped: boolean;
}

export function ArrowOverlay({ arrows, flipped }: ArrowOverlayProps) {
  if (arrows.length === 0) return null;

  return (
    <svg className="board-arrows-layer" viewBox="0 0 800 800" aria-hidden="true">
      {arrows.map((a, idx) => {
        if (a.from === a.to) return null;
        const p1 = squareCenter(a.from, flipped);
        const p2 = squareCenter(a.to, flipped);
        const dx = Math.abs(p2.x - p1.x);
        const dy = Math.abs(p2.y - p1.y);
        const isKnight = (dx === 200 && dy === 100) || (dx === 100 && dy === 200);
        const points = buildArrowPolygon(p1.x, p1.y, p2.x, p2.y, isKnight);
        if (!points) return null;
        return (
          <polygon
            key={`${a.kind ?? 'u'}-${a.from}-${a.to}-${a.color}-${idx}`}
            points={points}
            fill={ARROW_FILL[a.color]}
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}
