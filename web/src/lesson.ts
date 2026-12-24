import {
  BLACK_CITADEL_ID,
  applyMove,
  createEmptyState,
  type Color,
  type GameState,
  type Move,
  type PawnKind,
  type Piece,
  type PieceType,
  type SquareId,
} from '@temur/engine';

type Placed = [sq: SquareId, color: Color, type: PieceType, pawnKind?: PawnKind];

export interface Exercise {
  /** Key of its texts in uz.lesson.steps */
  id: 'giraffe' | 'camel' | 'elephant' | 'dabbaba' | 'picket' | 'ministers' | 'pawn' | 'mate' | 'citadel';
  /** The piece pictured beside the text */
  icon: PieceType;
  /** What the learner has to do: take every black piece, win, or bring the King into the citadel */
  goal: 'capture' | 'win' | 'citadel';
  /** Only White moves; after this many moves an unfinished exercise starts again */
  moves: number;
  pieces: Placed[];
}

/** The pieces ordinary chess does not have come first, hardest ones at the head */
export const EXERCISES: Exercise[] = [
  { id: 'giraffe', icon: 'Z', goal: 'capture', moves: 1, pieces: [['d3', 'w', 'Z'], ['e9', 'b', 'R']] },
  {
    id: 'camel', icon: 'C', goal: 'capture', moves: 2,
    pieces: [['c2', 'w', 'C'], ['d5', 'b', 'N'], ['g6', 'b', 'R']],
  },
  {
    // The pawn in between shows that the Elephant jumps
    id: 'elephant', icon: 'E', goal: 'capture', moves: 2,
    pieces: [['c3', 'w', 'E'], ['d4', 'w', 'P', 'PE'], ['g7', 'b', 'N']],
  },
  {
    id: 'dabbaba', icon: 'D', goal: 'capture', moves: 2,
    pieces: [['e3', 'w', 'D'], ['e4', 'w', 'P', 'PD'], ['g5', 'b', 'N']],
  },
  { id: 'picket', icon: 'T', goal: 'capture', moves: 1, pieces: [['c2', 'w', 'T'], ['h7', 'b', 'R']] },
  {
    id: 'ministers', icon: 'G', goal: 'capture', moves: 2,
    pieces: [['d4', 'w', 'G'], ['g4', 'w', 'V'], ['e5', 'b', 'N'], ['g5', 'b', 'C']],
  },
  { id: 'pawn', icon: 'P', goal: 'capture', moves: 2, pieces: [['e4', 'w', 'P', 'PN'], ['d6', 'b', 'R']] },
  {
    id: 'mate', icon: 'R', goal: 'win', moves: 1,
    pieces: [['f1', 'w', 'K'], ['a9', 'w', 'R'], ['b2', 'w', 'R'], ['k10', 'b', 'K']],
  },
  {
    id: 'citadel', icon: 'K', goal: 'citadel', moves: 2,
    pieces: [['b7', 'w', 'K'], ['f5', 'b', 'K'], ['g1', 'b', 'R'], ['j3', 'b', 'R']],
  },
];

export function startExercise({ pieces }: Exercise): GameState {
  const state = createEmptyState({ kingSwapRule: 'disabled' }, { turn: 'w' });
  for (const [sq, color, type, pawnKind] of pieces) {
    const piece: Piece = { id: `${color}_${type}_${sq}`, color, type, pawnKind };
    state.board.set(sq, piece);
  }
  return state;
}

/** Plays the learner's move; White is to move again afterwards */
export function playExercise(
  { goal }: Exercise,
  state: GameState,
  move: Move,
): { state: GameState; solved: boolean } {
  const { board, winner } = applyMove(state, move);
  const solved =
    goal === 'win'
      ? winner === 'w'
      : goal === 'citadel'
        ? board.has(BLACK_CITADEL_ID)
        : ![...board.values()].some((piece) => piece.color === 'b');
  return { state: { ...state, board }, solved };
}
