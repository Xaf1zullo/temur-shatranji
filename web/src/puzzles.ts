import type { Move } from '@temur/engine';
import list from './puzzles.json';

export interface Puzzle {
  /** White is to move */
  fen: string;
  /** The solution: White's move, or White's, Black's answer and White's */
  moves: Array<Pick<Move, 'from' | 'to' | 'kind' | 'via'>>;
}

/** Made by scripts/make-puzzles.ts; shown one a day, then from the beginning again */
export const PUZZLES = list as Puzzle[];

/** Days since 1970 by the player's own clock, so that the new puzzle comes at their midnight */
export const today = (now = new Date()): number =>
  Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);

export const puzzleOf = (day: number): Puzzle => PUZZLES[day % PUZZLES.length]!;

export interface PuzzleRecord {
  lastSolved: number;
  /** Days in a row, up to and including lastSolved */
  streak: number;
}

export function restorePuzzleRecord(stored: unknown): PuzzleRecord {
  const { lastSolved, streak } = (stored ?? {}) as Partial<PuzzleRecord>;
  return Number.isInteger(lastSolved) && Number.isInteger(streak)
    ? { lastSolved: lastSolved!, streak: streak! }
    : { lastSolved: 0, streak: 0 };
}

/** The streak as of a day: it survives until a whole day is missed */
export const streakOn = ({ lastSolved, streak }: PuzzleRecord, day: number): number =>
  lastSolved >= day - 1 ? streak : 0;

export const solvedOn = (record: PuzzleRecord, day: number): PuzzleRecord =>
  record.lastSolved === day ? record : { lastSolved: day, streak: streakOn(record, day) + 1 };
