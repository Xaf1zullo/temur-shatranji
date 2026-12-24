/**
 * Collects daily puzzles from games the bot plays against itself, and proves that each has exactly
 * one solution. Prints one JSON puzzle per line:
 *   npx vite-node scripts/make-puzzles.ts <seed> <seconds>
 */
import {
  TamerlaneGame,
  coordToSquareId,
  createEmptyState,
  generateLegalMoves,
  oppositeColor,
  squareIdToCoord,
  toFEN,
  type GameSnapshot,
  type GameState,
  type Move,
} from '@temur/engine';
import { chooseBestAiMove, toEngineMove } from '../src/ai/aiEngine';
import type { Puzzle } from '../src/puzzles';
import { solverBoard, winsAtOnce, winsInTwo } from './solver';

const [seed = 1, seconds = 60] = process.argv.slice(2).map(Number);
let random = seed * 7919;
const rnd = () => {
  random = (Math.imul(random, 1103515245) + 12345) & 0x7fffffff;
  return random / 0x80000000;
};

/** The position with White to move, turned round and with the colours exchanged if needed */
function forWhite(s: GameSnapshot): GameState {
  const turn = s.turn === 'b';
  const swap = (flags: { w: boolean; b: boolean }) => (turn ? { w: flags.b, b: flags.w } : flags);
  const state = createEmptyState({}, {
    turn: 'w',
    kingSwapUsed: swap(s.kingSwapUsed),
    citadelExchangeUsed: swap(s.citadelExchangeUsed),
  });
  for (const [sq, piece] of s.board) {
    const { file, rank } = squareIdToCoord(sq);
    const to = turn ? coordToSquareId({ file: 10 - file, rank: 9 - rank }) : sq;
    state.board.set(to, { ...piece, color: turn ? oppositeColor(piece.color) : piece.color });
  }
  return state;
}

const short = ({ from, to, kind, via }: Move): Puzzle['moves'][number] => ({ from, to, kind, via });

function toPuzzle(state: GameState): Puzzle | null {
  if (state.board.size < 9) return null;
  const board = solverBoard(state);
  const legal = generateLegalMoves(state);
  const once = winsAtOnce(board);
  if (once.length === 1) {
    const move = toEngineMove(board, once[0]!, legal)!;
    const end = new TamerlaneGame(state).makeMove(move);
    return end.status === 'checkmate' ? { fen: toFEN(state), moves: [short(move)] } : null;
  }
  if (once.length > 0) return null;
  const twice = winsInTwo(board);
  if (twice.length !== 1) return null;

  const key = toEngineMove(board, twice[0]!, legal)!;
  const next = new TamerlaneGame(state).makeMove(key);
  board.make(twice[0]!);
  // The answer that leaves the fewest ways to win
  const replies = board.legalMoves().map((reply) => {
    board.make(reply);
    const wins = winsAtOnce(board).length;
    board.undo();
    return { reply, wins };
  });
  replies.sort((a, b) => a.wins - b.wins);
  const reply = toEngineMove(board, replies[0]!.reply, generateLegalMoves(next))!;
  board.make(replies[0]!.reply);
  const then = new TamerlaneGame(next).makeMove(reply);
  const last = toEngineMove(board, winsAtOnce(board)[0]!, generateLegalMoves(then))!;
  return { fen: toFEN(state), moves: [short(key), short(reply), short(last)] };
}

const stopAt = Date.now() + seconds * 1000;
while (Date.now() < stopAt) {
  const game = new TamerlaneGame();
  for (let i = 0; i < 8; i++) {
    const legal = game.getLegalMoves();
    game.makeMove(legal[Math.floor(rnd() * legal.length)]!);
  }
  const strong = rnd() < 0.5 ? 'w' : 'b';
  while (game.getState().status === 'active' && game.getState().moveHistory.length < 220) {
    const isStrong = game.getState().turn === strong;
    const move = chooseBestAiMove(game.toFEN(), isStrong ? 'hard' : 'medium', [], {
      timeMs: isStrong ? 25 : 40,
      random: rnd,
    })!;
    game.makeMove(move);
  }
  const { winner, undoStack } = game.getState();
  if (!winner) continue;
  // The winner was to move one, three and five plies before the end; the longer puzzle is better
  for (const back of [5, 3, 1]) {
    const position = undoStack[undoStack.length - back];
    const puzzle = position && toPuzzle(forWhite(position));
    if (!puzzle) continue;
    console.log(JSON.stringify(puzzle));
    break;
  }
}
