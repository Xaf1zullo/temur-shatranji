import { TamerlaneGame, type GameState, type Move } from '@temur/engine';

/** Every position of a game from the first to the current one; null if its moves cannot be replayed */
export function gamePositions(state: GameState): GameState[] | null {
  const { undoStack, moveHistory, rules } = state;
  if (undoStack.length === moveHistory.length) {
    return [...undoStack.map((s) => ({ ...s, rules, moveHistory: [], undoStack: [] })), state];
  }
  // An online game arrives as its last position and the list of moves
  try {
    const game = new TamerlaneGame();
    const positions = [game.getState()];
    for (const { move } of moveHistory) {
      positions.push(game.makeMove({ from: move.from, to: move.to, kind: move.kind } as Move));
    }
    return positions;
  } catch {
    return null;
  }
}
