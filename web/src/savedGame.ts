import { TamerlaneGame, type Color, type GameState, type Move } from '@temur/engine';
import type { AiDifficulty } from './ai/aiEngine';

/** An unfinished game against the bot or on one screen, kept as its moves so that undo still works */
export interface SavedGame {
  mode: 'bot' | 'local';
  playerColor: Color;
  difficulty: AiDifficulty;
  moves: Array<Pick<Move, 'from' | 'to' | 'kind' | 'via'>>;
}

export function restoreSavedGame(stored: unknown): SavedGame | null {
  const saved = stored as Partial<SavedGame> | null;
  const isValid =
    saved !== null &&
    typeof saved === 'object' &&
    (saved.mode === 'bot' || saved.mode === 'local') &&
    (saved.playerColor === 'w' || saved.playerColor === 'b') &&
    ['easy', 'medium', 'hard'].includes(saved.difficulty ?? '') &&
    Array.isArray(saved.moves) &&
    saved.moves.length > 0;
  return isValid ? (saved as SavedGame) : null;
}

export const movesToSave = (state: GameState): SavedGame['moves'] =>
  state.moveHistory.map(({ move: { from, to, kind, via } }) => ({ from, to, kind, via }));

/** Null when the moves no longer make a legal game, for example after a rule was corrected */
export function replaySavedGame({ moves }: SavedGame): TamerlaneGame | null {
  try {
    const game = new TamerlaneGame();
    for (const move of moves) game.makeMove(move as Move);
    return game;
  } catch {
    return null;
  }
}
