import {
  TamerlaneGame,
  applyMove,
  generateLegalMoves,
  squareIdToCoord,
  type Color,
  type GameState,
  type Move,
  type PieceType,
} from '@temur/engine';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

const PIECE_VALUES: Record<PieceType, number> = {
  K: 20000,
  PR: 900,
  AK: 950,
  R: 550,
  Z: 460,
  T: 390,
  N: 340,
  C: 300,
  D: 240,
  E: 210,
  V: 180,
  G: 175,
  P: 100,
};

export function evaluateState(state: GameState, perspective: Color): number {
  if (state.status === 'checkmate' || state.status === 'stalemate' || state.status === 'bare_king') {
    if (state.winner === perspective) return 100_000 - state.moveHistory.length;
    if (state.winner) return -100_000 + state.moveHistory.length;
    return 0;
  }
  if (
    state.status === 'draw_citadel' ||
    state.status === 'draw_repetition' ||
    state.status === 'draw_fifty_move'
  ) {
    return 0;
  }

  let score = 0;
  for (const [sq, piece] of state.board.entries()) {
    const sign = piece.color === perspective ? 1 : -1;
    let val = PIECE_VALUES[piece.type];

    // Positional bonuses on 11x10 board
    if (sq !== 'l2' && sq !== 'z9') {
      const coord = squareIdToCoord(sq);
      const centerDist = Math.abs(coord.file - 5) + Math.abs(coord.rank - 4.5);
      if (piece.type === 'P') {
        const advance = piece.color === 'w' ? coord.rank - 2 : 7 - coord.rank;
        val += Math.max(0, advance) * 14;
      } else if (piece.type !== 'K') {
        val += Math.round((10 - centerDist) * 3);
      }
    }

    score += sign * val;
  }

  if (state.inCheck) {
    score += state.inCheck === perspective ? -35 : 35;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.captured ? PIECE_VALUES[a.captured.type] : 0) +
      (a.promotionTo ? PIECE_VALUES[a.promotionTo] : 0) +
      (a.kind === 'king_swap' ? -50 : 0);
    const scoreB =
      (b.captured ? PIECE_VALUES[b.captured.type] : 0) +
      (b.promotionTo ? PIECE_VALUES[b.promotionTo] : 0) +
      (b.kind === 'king_swap' ? -50 : 0);
    return scoreB - scoreA;
  });
}

function alphabeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingColor: Color,
  deadline: number,
): number {
  if (depth === 0 || state.status !== 'active' || Date.now() > deadline) {
    return evaluateState(state, maximizingColor);
  }

  const moves = orderMoves(generateLegalMoves(state));
  if (moves.length === 0) {
    return evaluateState(state, maximizingColor);
  }

  const isMax = state.turn === maximizingColor;
  if (isMax) {
    let best = -Infinity;
    for (const m of moves) {
      const next = applyMove(state, m);
      const val = alphabeta(next, depth - 1, alpha, beta, maximizingColor, deadline);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta || Date.now() > deadline) break;
    }
    return best;
  }

  let best = Infinity;
  for (const m of moves) {
    const next = applyMove(state, m);
    const val = alphabeta(next, depth - 1, alpha, beta, maximizingColor, deadline);
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (alpha >= beta || Date.now() > deadline) break;
  }
  return best;
}

export function chooseBestAiMove(fen: string, difficulty: AiDifficulty): Move | null {
  const game = TamerlaneGame.fromFEN(fen);
  const state = game.getState();
  const legal = orderMoves(generateLegalMoves(state));
  if (legal.length === 0) return null;

  const aiColor = state.turn;
  const depth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
  const timeBudgetMs = difficulty === 'easy' ? 250 : difficulty === 'medium' ? 750 : 1800;
  const deadline = Date.now() + timeBudgetMs;

  const scored: Array<{ move: Move; score: number }> = [];
  let alpha = -Infinity;
  const beta = Infinity;

  // Limit candidate branching slightly on hard depth 3 so 11x10 responds smoothly < 1.8s
  const candidates = difficulty === 'hard' ? legal.slice(0, 38) : legal;

  for (const move of candidates) {
    const next = applyMove(state, move);
    const score = alphabeta(next, depth - 1, alpha, beta, aiColor, deadline);
    scored.push({ move, score });
    if (score > alpha) alpha = score;
    if (Date.now() > deadline && scored.length >= 3) break;
  }

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const topN = scored.slice(0, Math.min(4, scored.length));
    return topN[Math.floor(Math.random() * topN.length)]!.move;
  }

  return scored[0]!.move;
}
