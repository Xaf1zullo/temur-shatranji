import { describe, expect, it } from 'vitest';
import { TamerlaneGame, createEmptyState, generateLegalMoves, toFEN, type Color, type PieceType } from '@temur/engine';
import { chooseBestAiMove } from '../src/ai/aiEngine';

const position = (turn: Color, pieces: Record<string, [Color, PieceType]>) => {
  const state = createEmptyState({}, { turn });
  for (const [sq, [color, type]] of Object.entries(pieces)) state.board.set(sq, { id: sq, color, type });
  return state;
};
const quick = { timeMs: 300 };

describe('The bot', () => {
  it.each(['easy', 'medium', 'hard'] as const)('plays a legal opening move on %s', (difficulty) => {
    const game = new TamerlaneGame();
    const move = chooseBestAiMove(game.toFEN(), difficulty, [], quick)!;
    expect(generateLegalMoves(game.getState())).toContainEqual(move);
  });

  it.each(['medium', 'hard'] as const)('takes an undefended Rook on %s', (difficulty) => {
    const state = position('w', { a1: ['w', 'K'], k10: ['b', 'K'], d5: ['w', 'R'], d9: ['b', 'R'] });
    expect(chooseBestAiMove(toFEN(state), difficulty, [], quick)).toMatchObject({ from: 'd5', to: 'd9' });
  });

  it.each(['medium', 'hard'] as const)('does not give a Rook for a protected Elephant on %s', (difficulty) => {
    const state = position('w', {
      a1: ['w', 'K'], k10: ['b', 'K'], d5: ['w', 'R'], d9: ['b', 'E'], h9: ['b', 'R'],
    });
    for (let i = 0; i < 5; i++) {
      expect(chooseBestAiMove(toFEN(state), difficulty, [], quick)?.to).not.toBe('d9');
    }
  });

  it('mates in one on every level', () => {
    const state = position('w', { f1: ['w', 'K'], k10: ['b', 'K'], a9: ['w', 'R'], b1: ['w', 'R'] });
    state.kingSwapUsed.b = true;
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const move = chooseBestAiMove(toFEN(state), difficulty, [], quick)!;
      expect(new TamerlaneGame(state).makeMove(move).status).toMatch(/checkmate|stalemate/);
    }
  });

  it('saves a lost game by entering the citadel', () => {
    const state = position('w', { a8: ['w', 'K'], f5: ['b', 'K'], g1: ['b', 'R'], j3: ['b', 'R'] });
    expect(chooseBestAiMove(toFEN(state), 'hard', [], quick)?.to).toBe('z9');
  });

  it('does not repeat a position when it is winning', () => {
    const state = position('w', { a1: ['w', 'K'], k10: ['b', 'K'], d5: ['w', 'R'], f3: ['w', 'R'] });
    state.halfMoveClock = 20;
    const favourite = chooseBestAiMove(toFEN(state), 'hard', [], { ...quick, random: () => 0.5 })!;
    // Say that the position after its favourite move has been on the board before
    const after = new TamerlaneGame(state).makeMove(favourite);
    const filler = toFEN(state);
    const past = [toFEN({ ...after, turn: 'b' }), filler, filler];
    const next = chooseBestAiMove(toFEN(state), 'hard', past, { ...quick, random: () => 0.5 })!;
    expect([next.from, next.to]).not.toEqual([favourite.from, favourite.to]);
  });

  it('returns nothing when the game is over', () => {
    const state = position('b', { f1: ['w', 'K'], k10: ['b', 'K'], a9: ['w', 'R'], b10: ['w', 'R'] });
    state.kingSwapUsed.b = true;
    expect(chooseBestAiMove(toFEN(state), 'hard', [], quick)).toBeNull();
  });
});
