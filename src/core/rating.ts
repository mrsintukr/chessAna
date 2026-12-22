export function updatePuzzleRating(playerRating: number, puzzleRating: number, solved: boolean): { next: number; delta: number } {
  const k = 28;
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - playerRating) / 400));
  const actual = solved ? 1 : 0;
  let delta = Math.round(k * (actual - expected));
  if (solved && delta < 4) delta = 4;
  if (!solved && delta > -4) delta = -4;
  const next = Math.max(400, Math.min(3200, playerRating + delta));
  return { next, delta: next - playerRating };
}
