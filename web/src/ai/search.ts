import type { GameState } from '@temur/engine';
import {
  CELLS,
  FILE,
  FastBoard,
  KINDS,
  M,
  PROMOTES_TO,
  RANK,
  T,
  WHITE_CITADEL,
  fromOf,
  kindOf,
  toOf,
} from './fastBoard';

/** Worth of each piece in hundredths of a pawn-and-a-bit; most pieces here are far weaker than a Rook */
const PIECE_VALUES = new Int16Array(KINDS);
for (const [kind, value] of [
  // The first royal piece cannot be lost before mate; this is the worth of a spare one
  [T.K, 450], [T.PR, 450], [T.AK, 450],
  [T.R, 600], [T.Z, 380], [T.T, 340], [T.N, 330], [T.C, 280],
  [T.V, 150], [T.G, 135], [T.D, 130], [T.E, 120],
  [T.PP0, 85], [T.PP1, 130], [T.PP2, 170], [T.PP_REST, 170],
] as const) {
  PIECE_VALUES[kind] = value;
}
for (let kind = T.PD as number; kind <= T.PRK; kind++) PIECE_VALUES[kind] = 70;

/** How much each piece gains from standing in the middle, per step towards it */
const CENTRE_WEIGHT = new Int8Array(KINDS);
for (const [kind, weight] of [
  [T.K, -3], [T.PR, -2], [T.AK, -2], [T.R, 1], [T.Z, 2], [T.T, 4], [T.N, 7], [T.C, 5],
  [T.V, 5], [T.G, 5], [T.D, 4], [T.E, 4],
] as const) {
  CENTRE_WEIGHT[kind] = weight;
}

/** Worth of every piece on every cell. A few points of chance keep the bot from repeating itself */
function createValues(random: () => number): Int16Array {
  const values = new Int16Array(64 * CELLS);
  for (let kind = 1; kind < KINDS; kind++) {
    const becomes = PROMOTES_TO[kind]!;
    for (let cell = 0; cell < CELLS; cell++) {
      if (RANK[cell] === -9) continue;
      for (let side = 0; side < 2; side++) {
        const rank = side === 0 ? RANK[cell]! : 9 - RANK[cell]!;
        let value = PIECE_VALUES[kind]! + Math.floor(random() * 5);
        if (kind >= T.PD && kind <= T.PP2) {
          const advance = Math.max(0, rank - 2) / 7;
          const goal = becomes ? PIECE_VALUES[becomes]! - 70 : 200;
          value += Math.round(24 * advance + Math.max(0, goal) * 0.6 * advance ** 3);
          value += 5 - Math.abs(FILE[cell]! - 5);
        } else {
          const steps = 5 - Math.max(Math.abs(FILE[cell]! - 5), Math.abs(rank - 4.5));
          value += Math.round(steps * CENTRE_WEIGHT[kind]!);
          // Bring the pieces out of the first two ranks
          if (kind > T.AK && rank <= 1) value -= 8;
        }
        values[((side << 5) | kind) * CELLS + cell] = value;
      }
    }
  }
  return values;
}

export const MATE = 30_000;
const MATE_ZONE = MATE - 500;
const INFINITE = 32_000;
const MAX_PLY = 60;
const MOVES_PER_PLY = 512;

const TT_SIZE = 1 << 18;
const EXACT = 1;
const AT_LEAST = 2;
const AT_MOST = 3;

export interface ScoredMove {
  move: number;
  score: number;
}

export interface SearchResult {
  /** Best first. Only the first score is exact unless `exactScores` was asked for */
  moves: ScoredMove[];
  depth: number;
  nodes: number;
}

export interface SearchLimits {
  maxDepth: number;
  timeMs: number;
  /** Judge every move exactly rather than only finding the best one; much slower */
  exactScores?: boolean;
  /** Follow captures to the end of the exchange before judging a position */
  quiescence?: boolean;
  random?: () => number;
}

/**
 * Working memory, several megabytes of it, shared by all searches: they run one after another, and
 * a review of a game makes a hundred of them.
 */
const TABLES = {
  keyLo: new Int32Array(TT_SIZE),
  keyHi: new Int32Array(TT_SIZE),
  ttMove: new Int32Array(TT_SIZE),
  ttScore: new Int16Array(TT_SIZE),
  ttDepth: new Int8Array(TT_SIZE),
  ttBound: new Uint8Array(TT_SIZE),
  moves: new Int32Array((MAX_PLY + 40) * MOVES_PER_PLY),
  order: new Int32Array((MAX_PLY + 40) * MOVES_PER_PLY),
  killers: new Int32Array((MAX_PLY + 40) * 2),
  history: new Int32Array(64 * CELLS),
};

export class Searcher {
  readonly board: FastBoard;
  private readonly keyLo = TABLES.keyLo;
  private readonly keyHi = TABLES.keyHi;
  private readonly ttMove = TABLES.ttMove;
  private readonly ttScore = TABLES.ttScore;
  private readonly ttDepth = TABLES.ttDepth;
  private readonly ttBound = TABLES.ttBound;
  private readonly moves = TABLES.moves;
  private readonly order = TABLES.order;
  private readonly killers = TABLES.killers;
  private readonly history = TABLES.history;
  /** Hashes of the positions of the game so far, then of the line being examined */
  private readonly pastLo: number[] = [];
  private readonly pastHi: number[] = [];
  private nodes = 0;
  private deadline = 0;
  private stopped = false;
  private readonly quiescence: boolean;

  /** `past`: earlier positions of the game, oldest first, needed to see repetitions coming */
  constructor(state: GameState, past: GameState[], private readonly limits: SearchLimits) {
    const values = createValues(limits.random ?? Math.random);
    this.quiescence = limits.quiescence ?? true;
    for (const position of past) {
      const { lo, hi } = new FastBoard(position, values, PIECE_VALUES);
      this.pastLo.push(lo);
      this.pastHi.push(hi);
    }
    this.board = new FastBoard(state, values, PIECE_VALUES);
  }

  search(): SearchResult {
    const { maxDepth, timeMs, exactScores } = this.limits;
    const random = this.limits.random ?? Math.random;
    const started = Date.now();
    // An entry without its key or its bound is never read, so the rest may stay as it is
    for (const table of [this.keyLo, this.keyHi, this.ttBound, this.ttMove, this.killers, this.history]) {
      table.fill(0);
    }
    this.deadline = started + timeMs;

    let best: ScoredMove[] = this.board.legalMoves().map((move) => ({ move, score: -INFINITE }));
    // Equal moves are taken in the order they come
    for (let i = best.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [best[i], best[j]] = [best[j]!, best[i]!];
    }
    let depth = 0;
    if (best.length === 0) return { moves: best, depth, nodes: 0 };

    while (depth < maxDepth && !this.stopped) {
      const round = this.searchRoot(best, depth + 1, exactScores ?? false);
      if (this.stopped) {
        // An unfinished round starts with the old best move, so any better one it found counts
        if (round.length > 0) best = [round[0]!, ...best.filter((m) => m.move !== round[0]!.move)];
        break;
      }
      best = round;
      depth++;
      if (Math.abs(best[0]!.score) > MATE_ZONE) break;
      // The next round takes several times longer than this one; do not begin what cannot finish
      if (Date.now() - started > timeMs * 0.55) break;
    }
    return { moves: best, depth, nodes: this.nodes };
  }

  private searchRoot(order: ScoredMove[], depth: number, exactScores: boolean): ScoredMove[] {
    const results: ScoredMove[] = [];
    let alpha = -INFINITE;
    for (const { move } of order) {
      let score: number;
      if (results.length === 0 || exactScores) {
        score = this.play(move, depth - 1, -INFINITE, INFINITE, 0);
      } else {
        score = this.play(move, depth - 1, alpha, alpha + 1, 0);
        if (score > alpha && !this.stopped) score = this.play(move, depth - 1, alpha, INFINITE, 0);
      }
      if (this.stopped) break;
      results.push({ move, score });
      if (score > alpha) alpha = score;
    }
    // Stable, so moves that only failed to beat the best keep their earlier order
    return results.sort((a, b) => b.score - a.score);
  }

  /** Plays a legal move and returns its worth for the side that made it */
  private play(move: number, depth: number, alpha: number, beta: number, ply: number): number {
    const board = this.board;
    if (kindOf(move) === M.CITADEL && this.entersEnemyCitadel(move)) return 0;
    this.pastLo.push(board.lo);
    this.pastHi.push(board.hi);
    board.make(move);
    const score = -this.negamax(depth, -beta, -alpha, ply + 1, true);
    board.undo();
    this.pastLo.pop();
    this.pastHi.pop();
    return score;
  }

  private entersEnemyCitadel(move: number): boolean {
    return (toOf(move) === WHITE_CITADEL) === (this.board.turn === 1);
  }

  private isRepeated(): boolean {
    const { lo, hi, halfMoves } = this.board;
    const n = this.pastLo.length;
    for (let i = n - 4; i >= 0 && i >= n - halfMoves; i -= 2) {
      if (this.pastLo[i] === lo && this.pastHi[i] === hi) return true;
    }
    return false;
  }

  private isTimeUp(): boolean {
    if ((++this.nodes & 511) === 0 && Date.now() > this.deadline) this.stopped = true;
    return this.stopped;
  }

  /** Worth of the position for the side to move, without looking ahead */
  private evaluate(): number {
    const board = this.board;
    let score = board.score;
    const [white, black] = [board.material[0]!, board.material[1]!];
    const lead = white - black;
    // With a won game the weaker King must be driven to the edge and away from the citadel
    if (Math.abs(lead) > 250 && Math.min(white, black) < 1500) {
      const strong = lead > 0 ? 0 : 1;
      const hunted = this.highestRoyal(strong ^ 1);
      const hunter = this.highestRoyal(strong);
      if (hunted >= 0 && hunter >= 0) {
        const file = FILE[hunted]!;
        const rank = RANK[hunted]!;
        const fromCentre = Math.max(Math.abs(file - 5), Math.abs(rank - 4.5) + 0.5);
        const apart = Math.max(Math.abs(file - FILE[hunter]!), Math.abs(rank - RANK[hunter]!));
        const toRefuge =
          strong === 0
            ? Math.max(Math.abs(file - 11), Math.abs(rank - 1))
            : Math.max(Math.abs(file + 1), Math.abs(rank - 8));
        const bonus = fromCentre * 14 - apart * 7 + Math.min(toRefuge, 6) * 12;
        score += strong === 0 ? bonus : -bonus;
      }
    }
    // A draw comes closer with every move that changes nothing
    if (board.halfMoves > 40) score = Math.trunc((score * (140 - board.halfMoves)) / 100);
    return (board.turn === 0 ? score : -score) + 8;
  }

  private highestRoyal(side: number): number {
    const royals = this.board.royals;
    for (let i = side * 3; i < side * 3 + 3; i++) if (royals[i]! >= 0) return royals[i]!;
    return -1;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, mayPass: boolean): number {
    const board = this.board;
    if (board.halfMoves >= 100 || this.isRepeated()) return 0;
    const side = board.turn;
    const inCheck = board.isInCheck(side);
    if (inCheck) depth++;
    if (ply >= MAX_PLY) return this.evaluate();
    if (depth <= 0) return this.quiesce(alpha, beta, ply, 0);
    if (this.isTimeUp()) return 0;

    // A position met before, perhaps by another order of moves
    const slot = board.lo & (TT_SIZE - 1);
    let remembered = 0;
    if (this.keyLo[slot] === board.lo && this.keyHi[slot] === board.hi) {
      remembered = this.ttMove[slot]!;
      if (this.ttDepth[slot]! >= depth) {
        let score = this.ttScore[slot]!;
        if (score > MATE_ZONE) score -= ply;
        else if (score < -MATE_ZONE) score += ply;
        const bound = this.ttBound[slot]!;
        if (bound === EXACT || (bound === AT_LEAST && score >= beta) || (bound === AT_MOST && score <= alpha)) {
          return score;
        }
      }
    }

    const isNarrow = beta - alpha === 1;
    const standing = inCheck ? -INFINITE : this.evaluate();
    if (isNarrow && !inCheck && Math.abs(beta) < MATE_ZONE) {
      // Far enough ahead that a quiet move will not lose it
      if (depth <= 2 && standing - 130 * depth >= beta) return standing;
      // If even passing keeps the advantage, a real move will too
      if (mayPass && depth >= 3 && standing >= beta && board.material[side]! > 500) {
        this.pastLo.push(board.lo);
        this.pastHi.push(board.hi);
        board.makeNull();
        const score = -this.negamax(depth - 3 - (depth > 6 ? 1 : 0), -beta, -beta + 1, ply + 1, false);
        board.undo();
        this.pastLo.pop();
        this.pastHi.pop();
        if (this.stopped) return 0;
        if (score >= beta) return beta;
      }
    }

    const base = ply * MOVES_PER_PLY;
    const moves = this.moves;
    let end = board.generate(moves, base);
    if (inCheck) end = board.generateSwaps(moves, end);
    this.scoreMoves(base, end, remembered, ply);

    const alphaBefore = alpha;
    let best = -INFINITE;
    let bestMove = 0;
    let legal = 0;
    for (let i = base; ; i++) {
      if (i === end) {
        // Without any other legal move the King may still swap places with a friend
        if (legal > 0 || inCheck || end === base + MOVES_PER_PLY) break;
        const more = board.generateSwaps(moves, end);
        if (more === end) break;
        this.scoreMoves(end, more, 0, ply);
        end = more;
      }
      const move = this.pickNext(i, end);
      const kind = kindOf(move);
      let score: number;
      if (kind === M.CITADEL && this.entersEnemyCitadel(move)) {
        legal++;
        score = 0;
      } else {
        const isQuiet = kind === M.PLAIN && board.cells[toOf(move)] === 0;
        // Near the end of the line a quiet move cannot make up for a large deficit
        if (isQuiet && legal > 0 && isNarrow && !inCheck && depth <= 2 && standing + 110 * depth + 60 <= alpha) {
          continue;
        }
        this.pastLo.push(board.lo);
        this.pastHi.push(board.hi);
        board.make(move);
        if (board.isInCheck(side)) {
          board.undo();
          this.pastLo.pop();
          this.pastHi.pop();
          continue;
        }
        legal++;
        if (legal === 1) {
          score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
        } else {
          // Later moves are expected to be worse: look less far unless one surprises
          let less = 0;
          if (isQuiet && depth >= 3 && legal > 4 && !inCheck) {
            less = 1 + (legal > 12 ? 1 : 0) + (legal > 30 && depth > 5 ? 1 : 0);
          }
          score = -this.negamax(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
          if (less > 0 && score > alpha) {
            score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true);
          }
          if (score > alpha && score < beta) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
        }
        board.undo();
        this.pastLo.pop();
        this.pastHi.pop();
        if (this.stopped) return 0;
      }

      if (score > best) {
        best = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (board.cells[toOf(move)] === 0) {
          if (this.killers[ply * 2] !== move) {
            this.killers[ply * 2 + 1] = this.killers[ply * 2]!;
            this.killers[ply * 2] = move;
          }
          const h = board.cells[fromOf(move)]! * CELLS + toOf(move);
          this.history[h] = Math.min(this.history[h]! + depth * depth, 500_000);
        }
        break;
      }
    }

    // Both checkmate and stalemate lose
    if (legal === 0) return -(MATE - ply);

    this.keyLo[slot] = board.lo;
    this.keyHi[slot] = board.hi;
    this.ttMove[slot] = bestMove;
    this.ttDepth[slot] = Math.min(depth, 100);
    this.ttScore[slot] = best > MATE_ZONE ? best + ply : best < -MATE_ZONE ? best - ply : best;
    this.ttBound[slot] = best >= beta ? AT_LEAST : best > alphaBefore ? EXACT : AT_MOST;
    return best;
  }

  /** Plays out captures and promotions, so that no exchange is judged halfway through */
  private quiesce(alpha: number, beta: number, ply: number, extra: number): number {
    if (this.isTimeUp()) return 0;
    const board = this.board;
    const standing = this.evaluate();
    if (!this.quiescence || extra > 16) return standing;
    if (standing >= beta) return standing;
    if (standing > alpha) alpha = standing;

    const side = board.turn;
    const base = ply * MOVES_PER_PLY;
    const end = board.generate(this.moves, base, true);
    this.scoreMoves(base, end, 0, ply);
    let best = standing;
    for (let i = base; i < end; i++) {
      const move = this.pickNext(i, end);
      const to = toOf(move);
      const victim = PIECE_VALUES[board.cells[to]! & 31]!;
      const attacker = board.cells[fromOf(move)]! & 31;
      const isPlain = kindOf(move) === M.PLAIN;
      if (isPlain) {
        if (standing + victim + 120 <= alpha) continue;
        // Taking a cheaper piece that is protected loses more than it wins
        if (attacker > T.AK && PIECE_VALUES[attacker]! > victim + 40 && board.isAttacked(to, side ^ 1)) continue;
      }
      board.make(move);
      if (board.isInCheck(side)) {
        board.undo();
        continue;
      }
      const score = -this.quiesce(-beta, -alpha, ply + 1, extra + 1);
      board.undo();
      if (this.stopped) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** The likeliest good moves first: that is what lets the rest be dismissed quickly */
  private scoreMoves(start: number, end: number, remembered: number, ply: number): void {
    const { cells } = this.board;
    for (let i = start; i < end; i++) {
      const move = this.moves[i]!;
      const to = toOf(move);
      const kind = kindOf(move);
      const attacker = cells[fromOf(move)]!;
      if (move === remembered) {
        this.order[i] = 1 << 30;
      } else if (kind === M.PROMOTE) {
        this.order[i] = (1 << 24) + PIECE_VALUES[PROMOTES_TO[attacker & 31]!]! * 64 + PIECE_VALUES[cells[to]! & 31]! * 64;
      } else if (cells[to] !== 0 && kind !== M.SWAP && kind !== M.EXCHANGE) {
        this.order[i] = (1 << 24) + PIECE_VALUES[cells[to]! & 31]! * 64 - PIECE_VALUES[attacker & 31]!;
      } else if (move === this.killers[ply * 2]) {
        this.order[i] = 1 << 23;
      } else if (move === this.killers[ply * 2 + 1]) {
        this.order[i] = (1 << 23) - 1;
      } else {
        this.order[i] = this.history[attacker * CELLS + to]!;
      }
    }
  }

  private pickNext(i: number, end: number): number {
    const { moves, order } = this;
    let top = i;
    for (let j = i + 1; j < end; j++) if (order[j]! > order[top]!) top = j;
    const move = moves[top]!;
    moves[top] = moves[i]!;
    order[top] = order[i]!;
    moves[i] = move;
    return move;
  }
}
