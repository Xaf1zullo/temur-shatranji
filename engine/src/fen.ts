import {
  BLACK_CITADEL_ID,
  BOARD_FILES,
  BOARD_RANKS,
  WHITE_CITADEL_ID,
  coordToSquareId,
} from './coords.js';
import { createEmptyState } from './setup.js';
import type { Color, GameSnapshot, GameState, PawnKind, Piece, PieceType, RuleSet } from './types.js';
import { DEFAULT_RULESET } from './types.js';

const TYPE_TO_CHAR: Record<Exclude<PieceType, 'P'>, string> = {
  K: 'K',
  PR: 'S',
  AK: 'A',
  G: 'G',
  V: 'V',
  R: 'R',
  N: 'N',
  C: 'C',
  E: 'E',
  D: 'D',
  T: 'T',
  Z: 'Z',
};

const CHAR_TO_TYPE: Record<string, Exclude<PieceType, 'P'>> = {
  K: 'K',
  S: 'PR',
  A: 'AK',
  G: 'G',
  V: 'V',
  R: 'R',
  N: 'N',
  C: 'C',
  E: 'E',
  D: 'D',
  T: 'T',
  Z: 'Z',
};

const VALID_PAWN_KINDS = new Set<PawnKind>([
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
]);

function encodePiece(piece: Piece): string {
  if (piece.type === 'P') {
    const ch = piece.color === 'w' ? 'P' : 'p';
    const kind = piece.pawnKind ?? 'PP';
    const stage = piece.pawnKind === 'PP' ? String(piece.pawnStage ?? 0) : '';
    const rest = piece.restingAtEnd ? 'r' : '';
    return `${ch}[${kind}${stage}${rest}]`;
  }
  const base = TYPE_TO_CHAR[piece.type];
  return piece.color === 'w' ? base : base.toLowerCase();
}

export function boardPositionKey(snapshot: Pick<GameSnapshot, 'board' | 'turn' | 'kingSwapUsed' | 'citadelExchangeUsed'>): string {
  const rankParts: string[] = [];
  for (let rank = BOARD_RANKS - 1; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < BOARD_FILES; file++) {
      const piece = snapshot.board.get(coordToSquareId({ file, rank }));
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += encodePiece(piece);
      }
    }
    if (empty > 0) row += String(empty);
    rankParts.push(row);
  }

  const wCit = snapshot.board.get(WHITE_CITADEL_ID);
  const bCit = snapshot.board.get(BLACK_CITADEL_ID);
  const citadels = `${wCit ? encodePiece(wCit) : '-'}:${bCit ? encodePiece(bCit) : '-'}`;
  const swapFlags = `${snapshot.kingSwapUsed.w ? '-' : 'W'}${snapshot.kingSwapUsed.b ? '-' : 'B'}`;
  // Written only once used, so positions saved before this rule existed stay valid
  const exchanged = `${snapshot.citadelExchangeUsed.w ? 'x' : ''}${snapshot.citadelExchangeUsed.b ? 'y' : ''}`;
  return `${rankParts.join('/')} ${citadels} ${snapshot.turn} ${swapFlags}${exchanged}`;
}

export function toFEN(state: Pick<GameState, 'board' | 'turn' | 'kingSwapUsed' | 'citadelExchangeUsed' | 'halfMoveClock' | 'fullMoveNumber'>): string {
  const posKey = boardPositionKey(state);
  return `${posKey} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

export function fromFEN(fen: string, customRules: Partial<RuleSet> = {}): GameState {
  const parts = fen.trim().split(/\s+/);
  if (parts.length !== 6) {
    throw new Error(`Invalid Tamerlane FEN: expected 6 fields, got ${parts.length}`);
  }

  const [boardStr, citadelStr, turnStr, swapStr, halfStr, fullStr] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];

  const rankStrings = boardStr.split('/');
  if (rankStrings.length !== BOARD_RANKS) {
    throw new Error(`Invalid Tamerlane FEN: expected ${BOARD_RANKS} ranks, got ${rankStrings.length}`);
  }

  const board = new Map<string, Piece>();
  let seq = 1;

  const parsePieceToken = (token: string, idxObj: { i: number }): Piece => {
    const ch = token[idxObj.i]!;
    const upper = ch.toUpperCase();
    const color: Color = ch === upper ? 'w' : 'b';
    idxObj.i++;

    if (upper === 'P') {
      if (token[idxObj.i] !== '[') {
        throw new Error(`Invalid pawn token in FEN at "${token}"`);
      }
      const closeIdx = token.indexOf(']', idxObj.i + 1);
      if (closeIdx === -1) {
        throw new Error(`Unclosed pawn metadata in FEN at "${token}"`);
      }
      const meta = token.slice(idxObj.i + 1, closeIdx);
      idxObj.i = closeIdx + 1;

      const match = /^([A-Z]+)([012]?)(r?)$/.exec(meta);
      if (!match) {
        throw new Error(`Invalid pawn metadata "${meta}"`);
      }
      const pawnKind = match[1] as PawnKind;
      if (!VALID_PAWN_KINDS.has(pawnKind)) {
        throw new Error(`Unknown pawnKind "${pawnKind}"`);
      }
      const pawnStage = match[2] ? (Number(match[2]) as 0 | 1 | 2) : pawnKind === 'PP' ? 0 : undefined;
      const restingAtEnd = match[3] === 'r';
      return {
        id: `${color}_${pawnKind}_${seq++}`,
        color,
        type: 'P',
        pawnKind,
        pawnStage,
        restingAtEnd,
      };
    }

    const type = CHAR_TO_TYPE[upper];
    if (!type) {
      throw new Error(`Unknown piece character "${ch}" in FEN`);
    }
    return {
      id: `${color}_${type}_${seq++}`,
      color,
      type,
    };
  };

  for (let rIdx = 0; rIdx < BOARD_RANKS; rIdx++) {
    const rank = BOARD_RANKS - 1 - rIdx;
    const row = rankStrings[rIdx]!;
    let file = 0;
    const cursor = { i: 0 };
    while (cursor.i < row.length) {
      const c = row[cursor.i]!;
      if (c >= '0' && c <= '9') {
        let numStr = '';
        while (cursor.i < row.length && row[cursor.i]! >= '0' && row[cursor.i]! <= '9') {
          numStr += row[cursor.i]!;
          cursor.i++;
        }
        file += Number(numStr);
      } else {
        if (file >= BOARD_FILES) {
          throw new Error(`Rank ${rank + 1} exceeds ${BOARD_FILES} files`);
        }
        const piece = parsePieceToken(row, cursor);
        board.set(coordToSquareId({ file, rank }), piece);
        file++;
      }
    }
    if (file !== BOARD_FILES) {
      throw new Error(`Rank ${rank + 1} has ${file} files, expected ${BOARD_FILES}`);
    }
  }

  const [wCitStr, bCitStr] = citadelStr.split(':');
  if (wCitStr === undefined || bCitStr === undefined) {
    throw new Error(`Invalid citadel field "${citadelStr}"`);
  }
  if (wCitStr !== '-') {
    const cursor = { i: 0 };
    const piece = parsePieceToken(wCitStr, cursor);
    if (cursor.i !== wCitStr.length) throw new Error(`Invalid white citadel token "${wCitStr}"`);
    board.set(WHITE_CITADEL_ID, piece);
  }
  if (bCitStr !== '-') {
    const cursor = { i: 0 };
    const piece = parsePieceToken(bCitStr, cursor);
    if (cursor.i !== bCitStr.length) throw new Error(`Invalid black citadel token "${bCitStr}"`);
    board.set(BLACK_CITADEL_ID, piece);
  }

  if (turnStr !== 'w' && turnStr !== 'b') {
    throw new Error(`Invalid active turn "${turnStr}"`);
  }
  if (!/^[W-][B-]x?y?$/.test(swapStr)) {
    throw new Error(`Invalid kingSwap flags "${swapStr}"`);
  }

  const halfMoveClock = Number(halfStr);
  const fullMoveNumber = Number(fullStr);
  if (!Number.isInteger(halfMoveClock) || halfMoveClock < 0) {
    throw new Error(`Invalid halfMoveClock "${halfStr}"`);
  }
  if (!Number.isInteger(fullMoveNumber) || fullMoveNumber < 1) {
    throw new Error(`Invalid fullMoveNumber "${fullStr}"`);
  }

  const rules: RuleSet = { ...DEFAULT_RULESET, ...customRules };
  const state = createEmptyState(rules, {
    turn: turnStr,
    kingSwapUsed: {
      w: swapStr[0] === '-',
      b: swapStr[1] === '-',
    },
    citadelExchangeUsed: { w: swapStr.includes('x'), b: swapStr.includes('y') },
    halfMoveClock,
    fullMoveNumber,
  });
  state.board = board;
  const key = boardPositionKey(state);
  state.positionCounts.set(key, 1);
  return state;
}
