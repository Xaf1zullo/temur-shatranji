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

  // Rank 1 (White) and Rank 10 (Black): a, c, e, g, i, k
  const rank1Types: Array<[number, PieceType]> = [
    [0, 'E'],
    [2, 'C'],
    [4, 'D'],
    [6, 'D'],
    [8, 'C'],
    [10, 'E'],
  ];
  for (const [file, type] of rank1Types) {
    board.set(coordToSquareId({ file, rank: 0 }), makePiece('w', type));
    board.set(coordToSquareId({ file, rank: 9 }), makePiece('b', type));
  }

  // Rank 2 (White) and Rank 9 (Black)
  const whiteRank2: PieceType[] =
    rules.startingArray === 'feminine'
      ? ['R', 'N', 'T', 'Z', 'V', 'K', 'G', 'Z', 'T', 'N', 'R']
      : ['R', 'N', 'T', 'Z', 'G', 'K', 'V', 'Z', 'T', 'N', 'R'];

  // 180-degree rotational symmetry for Black on Rank 9
  const blackRank9 = [...whiteRank2].reverse();

  for (let file = 0; file < 11; file++) {
    board.set(coordToSquareId({ file, rank: 1 }), makePiece('w', whiteRank2[file]!));
    board.set(coordToSquareId({ file, rank: 8 }), makePiece('b', blackRank9[file]!));
  }

  // Rank 3 (White pawns) and Rank 8 (Black pawns, rotated 180 degrees)
  const blackPawns = [...WHITE_PAWN_ORDER].reverse();
  for (let file = 0; file < 11; file++) {
    board.set(coordToSquareId({ file, rank: 2 }), makePiece('w', 'P', WHITE_PAWN_ORDER[file]!));
    board.set(coordToSquareId({ file, rank: 7 }), makePiece('b', 'P', blackPawns[file]!));
  }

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
