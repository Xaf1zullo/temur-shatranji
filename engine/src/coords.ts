import type { Color, Coord, SquareId } from './types.js';

export const BOARD_FILES = 11; // a..k (0..10)
export const BOARD_RANKS = 10; // 1..10 (0..9)

export const FILE_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] as const;

export const WHITE_CITADEL_ID: SquareId = 'l2';
export const BLACK_CITADEL_ID: SquareId = 'z9';

export const WHITE_CITADEL_COORD: Coord = { file: 11, rank: 1 };
export const BLACK_CITADEL_COORD: Coord = { file: -1, rank: 8 };

export function isMainCoord(file: number, rank: number): boolean {
  return file >= 0 && file < BOARD_FILES && rank >= 0 && rank < BOARD_RANKS;
}

export function isWhiteCitadelCoord(file: number, rank: number): boolean {
  return file === WHITE_CITADEL_COORD.file && rank === WHITE_CITADEL_COORD.rank;
}

export function isBlackCitadelCoord(file: number, rank: number): boolean {
  return file === BLACK_CITADEL_COORD.file && rank === BLACK_CITADEL_COORD.rank;
}

export function isCitadelId(sq: SquareId): boolean {
  return sq === WHITE_CITADEL_ID || sq === BLACK_CITADEL_ID;
}

export function isCitadelForColor(sq: SquareId, owner: Color): boolean {
  return owner === 'w' ? sq === WHITE_CITADEL_ID : sq === BLACK_CITADEL_ID;
}

export function coordToSquareId(coord: Coord): SquareId {
  if (isWhiteCitadelCoord(coord.file, coord.rank)) return WHITE_CITADEL_ID;
  if (isBlackCitadelCoord(coord.file, coord.rank)) return BLACK_CITADEL_ID;
  if (!isMainCoord(coord.file, coord.rank)) {
    throw new Error(`Invalid board coordinate: (${coord.file}, ${coord.rank})`);
  }
  return `${FILE_LETTERS[coord.file]}${coord.rank + 1}`;
}

export function squareIdToCoord(sq: SquareId): Coord {
  if (sq === WHITE_CITADEL_ID) return { ...WHITE_CITADEL_COORD };
  if (sq === BLACK_CITADEL_ID) return { ...BLACK_CITADEL_COORD };

  const match = /^([a-k])(10|[1-9])$/.exec(sq);
  if (!match) {
    throw new Error(`Invalid square id: "${sq}"`);
  }
  const file = FILE_LETTERS.indexOf(match[1] as (typeof FILE_LETTERS)[number]);
  const rank = Number(match[2]) - 1;
  return { file, rank };
}

export function isValidSquareId(sq: SquareId): boolean {
  if (sq === WHITE_CITADEL_ID || sq === BLACK_CITADEL_ID) return true;
  return /^([a-k])(10|[1-9])$/.test(sq);
}

export function allMainSquareIds(): SquareId[] {
  const result: SquareId[] = [];
  for (let rank = 0; rank < BOARD_RANKS; rank++) {
    for (let file = 0; file < BOARD_FILES; file++) {
      result.push(coordToSquareId({ file, rank }));
    }
  }
  return result;
}

export function allSquareIds(): SquareId[] {
  return [...allMainSquareIds(), WHITE_CITADEL_ID, BLACK_CITADEL_ID];
}

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}
