import { TamerlaneGame, generateLegalMoves, type Color, type Move } from '@temur/engine';
import { toEngineMove } from './aiEngine';
import { MATE, Searcher } from './search';

export interface ReviewRequest {
  /** Every position of the game, from the first to the last */
  fens: string[];
  /** The game ended in a draw by rule, so its last position is worth nothing to either side */
  drawn: boolean;
  /** Whose mistakes to look for; null for both sides */
  color: Color | null;
}

export interface Mistake {
  /** Index of the position in which the move was made */
  ply: number;
  better: Move;
  /** The answer that shows what was wrong with the move played, if there was one */
  punishment: Move | null;
}

/** Time for a first look at the whole game, then for a closer one at the worst moments */
const FIRST_LOOK_MS = 5000;
const CLOSER_LOOK_MS = 700;
const CANDIDATES = 3;
/** The smallest loss of winning chances that is called a mistake; 1 would be a won game thrown away */
const WORTH_TELLING = 0.12;

/** Winning chances, from 0 to 1. A Rook lost in an even game costs far more than in a decided one */
const chances = (score: number) => 1 / (1 + Math.exp(-score / 260));

interface Judged {
  score: number;
  /** Left as a question, since listing the engine's legal moves is slow */
  best: () => Move | null;
}

const nothing = () => null;

/**
 * Looks for the move that lost most. Yields the share of the work done, so that the caller can show
 * it or stop; returns null when nobody made a real mistake.
 */
export function* findMistake({ fens, drawn, color }: ReviewRequest): Generator<number, Mistake | null> {
  const positions = fens.map((fen) => TamerlaneGame.fromFEN(fen).getState());
  const last = positions.length - 1;

  /** Worth of a position for the side to move, and the best move there */
  const judge = (ply: number, timeMs: number): Judged => {
    const state = positions[ply]!;
    if (ply === last && drawn) return { score: 0, best: nothing };
    const past = positions.slice(Math.max(0, ply - state.halfMoveClock), ply);
    // Always the same random number: two looks at one position must agree
    const searcher = new Searcher(state, past, { maxDepth: 40, timeMs, random: () => 0.5 });
    const [best] = searcher.search().moves;
    if (!best) return { score: -MATE, best: nothing };
    return {
      score: best.score,
      best: () => toEngineMove(searcher.board, best.move, generateLegalMoves(state)) ?? null,
    };
  };
  const loss = (before: Judged, after: Judged) => chances(before.score) - chances(-after.score);

  const glanceMs = Math.min(80, Math.max(20, FIRST_LOOK_MS / positions.length));
  const steps = positions.length + CANDIDATES * 2;
  const judged: Judged[] = [];
  for (let ply = 0; ply <= last; ply++) {
    judged.push(judge(ply, glanceMs));
    yield judged.length / steps;
  }

  const suspects = positions
    .slice(0, last)
    .map((state, ply) => ({ ply, turn: state.turn, loss: loss(judged[ply]!, judged[ply + 1]!) }))
    .filter((m) => (!color || m.turn === color) && m.loss > WORTH_TELLING / 2)
    .sort((a, b) => b.loss - a.loss)
    .slice(0, CANDIDATES);

  let worst = null as { loss: number; mistake: Mistake } | null;
  for (const [i, { ply }] of suspects.entries()) {
    const before: Judged = judge(ply, CLOSER_LOOK_MS);
    yield (judged.length + i * 2 + 1) / steps;
    const after = judge(ply + 1, CLOSER_LOOK_MS);
    yield (judged.length + i * 2 + 2) / steps;
    const lost = loss(before, after);
    const better: Move | null = lost > WORTH_TELLING && lost > (worst?.loss ?? 0) ? before.best() : null;
    if (better) worst = { loss: lost, mistake: { ply, better, punishment: after.best() } };
  }
  return worst?.mistake ?? null;
}
