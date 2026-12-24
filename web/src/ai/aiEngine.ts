import { TamerlaneGame, generateLegalMoves, type Move } from '@temur/engine';
import { describeMove, type FastBoard } from './fastBoard';
import { Searcher, type SearchLimits } from './search';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

interface Level extends SearchLimits {
  /** Up to this many points are added to each move at random, so that weaker moves get played */
  noise: number;
}

const LEVELS: Record<AiDifficulty, Level> = {
  // Sees what it can take at once, but not that the piece is protected
  easy: { maxDepth: 1, timeMs: 1000, exactScores: true, quiescence: false, noise: 110 },
  // Plays out exchanges and sees simple threats
  medium: { maxDepth: 2, timeMs: 1500, exactScores: true, noise: 30 },
  hard: { maxDepth: 40, timeMs: 2000, noise: 0 },
};

/** The engine's own version of a move found on the fast board */
export function toEngineMove(board: FastBoard, move: number, legal: Move[]): Move | undefined {
  const { from, to, via, kind } = describeMove(board, move);
  return legal.find(
    (m) => m.from === from && m.to === to && (!kind || m.kind === kind) && (!via || m.via === via),
  );
}

/**
 * The bot's move. `pastFens` are the earlier positions of the game, oldest first; without them it
 * cannot know which positions are about to repeat.
 */
export function chooseBestAiMove(
  fen: string,
  difficulty: AiDifficulty,
  pastFens: string[] = [],
  options: { timeMs?: number; random?: () => number } = {},
): Move | null {
  const state = TamerlaneGame.fromFEN(fen).getState();
  const legal = generateLegalMoves(state);
  if (legal.length <= 1) return legal[0] ?? null;

  const random = options.random ?? Math.random;
  const { noise, ...limits } = LEVELS[difficulty];
  const past = pastFens.map((f) => TamerlaneGame.fromFEN(f).getState());
  const searcher = new Searcher(state, past, { ...limits, ...options, random });
  const { moves } = searcher.search();

  let best = moves[0]!;
  let bestScore = -Infinity;
  if (noise > 0) {
    for (const candidate of moves) {
      const score = candidate.score + random() * noise;
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
  }

  return toEngineMove(searcher.board, best.move, legal) ?? legal[0]!;
}
