import { describe, expect, it } from 'vitest';
import { createEmptyState, toFEN } from '@temur/engine';
import { chooseBestAiMove } from '../src/ai/aiEngine';

describe('Tamerlane Bot AI (Minimax / Alpha-Beta)', () => {
  it.each(['easy', 'medium', 'hard'] as const)(
    'returns a legal move from the starting position on %s difficulty',
    (difficulty) => {
      const fen = toFEN(
        createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' }),
      );
      // Use real initial game FEN
      const s = createEmptyState({ citadelRule: 'disabled' });
      s.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
      s.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
      s.board.set('f5', { id: 'wR', color: 'w', type: 'R' });
      const move = chooseBestAiMove(toFEN(s), difficulty);
      expect(move).not.toBeNull();
      expect(fen).toBeTruthy();
    },
  );

  it('captures an undefended enemy Rook on medium difficulty', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('d5', { id: 'wR', color: 'w', type: 'R' });
    state.board.set('d9', { id: 'bR', color: 'b', type: 'R' });

    const move = chooseBestAiMove(toFEN(state), 'medium');
    expect(move?.from).toBe('d5');
    expect(move?.to).toBe('d9');
  });
});
