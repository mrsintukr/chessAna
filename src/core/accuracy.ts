import type { Color, EngineScore } from './chessTypes';

/**
 * Convert an EngineScore (always from White's perspective) into effective centipawns
 * for Win% calculation and evaluation bar display.
 */
export function scoreToEffectiveCp(score: EngineScore, perspective: Color = 'w'): number {
  const sign = perspective === 'w' ? 1 : -1;
  if (score.mate !== undefined && score.mate !== null) {
    const m = score.mate * sign;
    if (m > 0) return Math.max(1200, 10000 - m * 100);
    if (m < 0) return Math.min(-1200, -10000 - m * 100);
    return 0;
  }
  const cp = (score.cp ?? 0) * sign;
  return Math.max(-2000, Math.min(2000, cp));
}

/**
 * Open Lichess Win% curve mapping centipawns (mover POV) -> [0, 100].
 * 0 cp -> 50%, +100 cp -> ~59.1%, +300 cp -> ~75.1%.
 */
export function scoreToWinPct(score: EngineScore, perspective: Color = 'w'): number {
  const sign = perspective === 'w' ? 1 : -1;
  if (score.mate !== undefined && score.mate !== null) {
    if (score.mate * sign > 0) return 100;
    if (score.mate * sign < 0) return 0;
  }
  const cp = (score.cp ?? 0) * sign;
  const clamped = Math.max(-4000, Math.min(4000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Format an EngineScore (White POV) for UI display like "+1.42", "-0.35", "M3", "-M2".
 */
export function formatScore(score: EngineScore | null | undefined): string {
  if (!score) return '0.0';
  if (score.mate !== undefined && score.mate !== null) {
    if (score.terminal) return score.mate > 0 ? '1-0' : '0-1';
    if (score.mate === 0) return '#';
    return score.mate > 0 ? `M${score.mate}` : `-M${Math.abs(score.mate)}`;
  }
  const pawns = (score.cp ?? 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Per-move accuracy [0, 100] from winning percentage lost (mover POV).
 */
export function moveAccuracyFromLoss(winPctLoss: number): number {
  const loss = Math.max(0, winPctLoss);
  if (loss === 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Compute aggregate game accuracy blending a volatility-weighted mean and harmonic mean,
 * mirroring how human intuition perceives single blunders vs solid play.
 */
export function computeGameAccuracy(moveAccuracies: number[], winPcts?: number[]): number {
  if (moveAccuracies.length === 0) return 0;
  if (moveAccuracies.length === 1) return round1(moveAccuracies[0]);

  // Harmonic mean (clamp floor at 1 to avoid division-by-zero blowup)
  const invSum = moveAccuracies.reduce((acc, a) => acc + 1 / Math.max(1, a), 0);
  const harmonic = moveAccuracies.length / invSum;

  // Volatility-weighted mean across sliding window of Win%
  let weighted = 0;
  if (winPcts && winPcts.length === moveAccuracies.length && winPcts.length >= 3) {
    const windowSize = Math.min(8, Math.max(2, Math.round(winPcts.length / 4)));
    let wSum = 0;
    let totalW = 0;
    for (let i = 0; i < moveAccuracies.length; i++) {
      const start = Math.max(0, i - Math.floor(windowSize / 2));
      const end = Math.min(winPcts.length, start + windowSize);
      const slice = winPcts.slice(start, end);
      const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
      const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
      const weight = Math.max(0.5, Math.min(4, Math.sqrt(variance) / 3));
      wSum += moveAccuracies[i] * weight;
      totalW += weight;
    }
    weighted = wSum / totalW;
  } else {
    weighted = moveAccuracies.reduce((a, b) => a + b, 0) / moveAccuracies.length;
  }

  return round1(Math.max(0, Math.min(100, weighted * 0.55 + harmonic * 0.45)));
}

/**
 * Rough heuristic performance rating estimate when baseline ratings exist.
 */
export function estimateGameRating(accuracy: number, opponentRating?: number): number | undefined {
  const base = Number.isFinite(opponentRating) && (opponentRating ?? 0) >= 300 ? (opponentRating as number) : 1200;
  // Map accuracy 50..100 roughly to -550..+450 adjustment around opponent baseline
  const rawFromAcc = 300 + Math.pow(Math.max(0, accuracy) / 100, 1.55) * 2350;
  const blended = base * 0.45 + rawFromAcc * 0.55;
  return Math.round(Math.max(100, Math.min(3100, blended)) / 25) * 25;
}

/** Exact score for a position that is already checkmate (White POV). */
export function checkmatedScore(sideToMoveMated: Color): EngineScore {
  return { mate: sideToMoveMated === 'w' ? -1 : 1, terminal: true };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
