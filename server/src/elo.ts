export function calculateEloUpdate(
  whiteElo: number,
  blackElo: number,
  scoreWhite: 1 | 0.5 | 0,
  kFactor = 32,
): { whiteNewElo: number; blackNewElo: number } {
  const expectedWhite = 1 / (1 + Math.pow(10, (blackElo - whiteElo) / 400));
  const expectedBlack = 1 - expectedWhite;
  const scoreBlack = 1 - scoreWhite;

  const whiteNewElo = Math.max(100, Math.round(whiteElo + kFactor * (scoreWhite - expectedWhite)));
  const blackNewElo = Math.max(100, Math.round(blackElo + kFactor * (scoreBlack - expectedBlack)));
  return { whiteNewElo, blackNewElo };
}
