import type { GameState } from '@temur/engine';
import { BLACK_CITADEL, CELLS, FastBoard, KINDS, M, WHITE_CITADEL, kindOf, toOf } from '../src/ai/fastBoard';

const NO_VALUES = new Int16Array(64 * CELLS);
export const solverBoard = (state: GameState) => new FastBoard(state, NO_VALUES, new Int16Array(KINDS));

/** Calls `test` with the move played and takes it back afterwards */
function after<T>(board: FastBoard, move: number, test: () => T): T {
  board.make(move);
  const result = test();
  board.undo();
  return result;
}

/** Moves after which the opponent has none: checkmate, or stalemate, which also wins here */
export const winsAtOnce = (board: FastBoard): number[] =>
  board.legalMoves().filter((move) => after(board, move, () => board.legalMoves().length === 0));

const isDraw = (board: FastBoard, move: number) =>
  kindOf(move) === M.CITADEL && toOf(move) === (board.turn === 0 ? BLACK_CITADEL : WHITE_CITADEL);

/** Moves after which every answer loses to a move that wins at once */
export const winsInTwo = (board: FastBoard): number[] =>
  board.legalMoves().filter((move) => {
    if (isDraw(board, move)) return false;
    return after(board, move, () => {
      const replies = board.legalMoves();
      return (
        replies.length > 0 &&
        replies.every(
          (reply) => !isDraw(board, reply) && after(board, reply, () => winsAtOnce(board).length > 0),
        )
      );
    });
  });
