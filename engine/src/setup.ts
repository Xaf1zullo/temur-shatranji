import { coordToSquareId } from './coords.js';
import type {
  Color,
  GameSnapshot,
  GameState,
  PawnKind,
  Piece,
  PieceType,
  PromotablePieceType,
  RuleSet,
  SquareId,
} from './types.js';
import { DEFAULT_RULESET } from './types.js';

export const PAWN_PROMOTION_MAP: Record<Exclude<PawnKind, 'PP'>, PromotablePieceType> = {
  PD: 'D',
  PC: 'C',
  PE: 'E',
  PG: 'G',
  PK: 'PR',
  PV: 'V',
  PZ: 'Z',
  PT: 'T',
  PN: 'N',
  PRK: 'R',
};

export const WHITE_PAWN_ORDER: readonly PawnKind[] = [
  'PP',
  'PD',
  'PC',
  'PE',
  'PG',
  'PK',
  'PV',
  'PZ',
  'PT',
  'PN',
  'PRK',
];

export const ROYAL_TYPES: ReadonlySet<PieceType> = new Set(['K', 'PR', 'AK']);

export function isRoyalPiece(piece: Piece): boolean {
  return ROYAL_TYPES.has(piece.type);
}

export function clonePiece(piece: Piece): Piece {
  return { ...piece };
}

export function cloneBoard(board: Map<SquareId, Piece>): Map<SquareId, Piece> {
  const next = new Map<SquareId, Piece>();
  for (const [sq, p] of board.entries()) {
    next.set(sq, clonePiece(p));
  }
  return next;
}

type ArrayEntry = PieceType | PawnKind | null;

const MASCULINE_ARRAY: ArrayEntry[][] = [
  ['E', null, 'C', null, 'D', null, 'D', null, 'C', null, 'E'],
  ['R', 'N', 'T', 'Z', 'G', 'K', 'V', 'Z', 'T', 'N', 'R'],
  [...WHITE_PAWN_ORDER],
];

/** The King's group stands one rank lower, with the King's pawn directly in front of him */
const FEMININE_ARRAY: ArrayEntry[][] = [
  ['E', null, 'C', null, 'G', 'K', 'V', null, 'C', null, 'E'],
  ['R', 'N', 'T', 'Z', 'D', 'PK', 'D', 'Z', 'T', 'N', 'R'],
  WHITE_PAWN_ORDER.map((kind) => (kind === 'PK' ? null : kind)),
];

function isPawnKind(entry: PieceType | PawnKind): entry is PawnKind {
  return (WHITE_PAWN_ORDER as readonly string[]).includes(entry);
}

export function createInitialBoard(rules: RuleSet = DEFAULT_RULESET): Map<SquareId, Piece> {
  const board = new Map<SquareId, Piece>();
  let seq = 1;
  const makePiece = (color: Color, type: PieceType, pawnKind?: PawnKind): Piece => {
    const id = `${color}_${pawnKind ?? type}_${seq++}`;
    if (type === 'P') {
      return {
        id,
        color,
        type,
        pawnKind,
        pawnStage: pawnKind === 'PP' ? 0 : undefined,
        restingAtEnd: false,
      };
    }
    return { id, color, type };
  };

  // White's three ranks from a to k; Black's are the same turned by 180 degrees
  const ranks = rules.startingArray === 'feminine' ? FEMININE_ARRAY : MASCULINE_ARRAY;
  ranks.forEach((row, rank) => {
    row.forEach((entry, file) => {
      if (!entry) return;
      const [type, pawnKind]: [PieceType, PawnKind?] = isPawnKind(entry) ? ['P', entry] : [entry];
      board.set(coordToSquareId({ file, rank }), makePiece('w', type, pawnKind));
      board.set(coordToSquareId({ file: 10 - file, rank: 9 - rank }), makePiece('b', type, pawnKind));
    });
  });

  return board;
}

export function createSnapshot(
  board: Map<SquareId, Piece>,
  overrides: Partial<Omit<GameSnapshot, 'board'>> = {},
): GameSnapshot {
  return {
    board: cloneBoard(board),
    turn: overrides.turn ?? 'w',
    kingSwapUsed: overrides.kingSwapUsed ? { ...overrides.kingSwapUsed } : { w: false, b: false },
    citadelExchangeUsed: overrides.citadelExchangeUsed
      ? { ...overrides.citadelExchangeUsed }
      : { w: false, b: false },
    halfMoveClock: overrides.halfMoveClock ?? 0,
    fullMoveNumber: overrides.fullMoveNumber ?? 1,
    positionCounts: overrides.positionCounts
      ? new Map(overrides.positionCounts)
      : new Map<string, number>(),
    status: overrides.status ?? 'active',
    winner: overrides.winner ?? null,
    inCheck: overrides.inCheck ?? null,
    capturedByWhite: overrides.capturedByWhite ? overrides.capturedByWhite.map(clonePiece) : [],
    capturedByBlack: overrides.capturedByBlack ? overrides.capturedByBlack.map(clonePiece) : [],
  };
}

export function createEmptyState(
  customRules: Partial<RuleSet> = {},
  overrides: Partial<Omit<GameSnapshot, 'board'>> = {},
): GameState {
  const rules: RuleSet = { ...DEFAULT_RULESET, ...customRules };
  const snapshot = createSnapshot(new Map(), overrides);
  return {
    ...snapshot,
    rules,
    moveHistory: [],
    undoStack: [],
  };
}
