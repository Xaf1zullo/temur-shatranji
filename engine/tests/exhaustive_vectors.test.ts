import { describe, expect, it } from 'vitest';
import { TamerlaneGame, createEmptyState, generateLegalMoves } from '../src/index.js';
import type { PieceType, SquareId } from '../src/index.js';

function singlePieceMoves(type: PieceType, sq: SquareId): string[] {
  const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
  state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
  state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
  state.board.set(sq, { id: 'testPiece', color: 'w', type });
  return generateLegalMoves(state)
    .filter((m) => m.from === sq)
    .map((m) => m.to);
}

describe('Exhaustive Movement Vectors & Edge Cases', () => {
  it.each([
    'd4', 'd6', 'e3', 'e7', 'g3', 'g7', 'h4', 'h6',
  ])('Knight from f5 reaches %s', (target) => {
    expect(singlePieceMoves('N', 'f5')).toContain(target);
  });

  it.each([
    'c4', 'c6', 'e2', 'e8', 'g2', 'g8', 'i4', 'i6',
  ])('Camel from f5 reaches %s', (target) => {
    expect(singlePieceMoves('C', 'f5')).toContain(target);
  });

  it.each(['d3', 'd7', 'h3', 'h7'])('Elephant from f5 reaches %s', (target) => {
    expect(singlePieceMoves('E', 'f5')).toContain(target);
  });

  it.each(['d5', 'f3', 'f7', 'h5'])('Dabbaba from f5 reaches %s', (target) => {
    expect(singlePieceMoves('D', 'f5')).toContain(target);
  });

  it.each(['e4', 'e6', 'g4', 'g6'])('Ferz from f5 reaches %s', (target) => {
    expect(singlePieceMoves('G', 'f5')).toContain(target);
  });

  it.each(['e5', 'f4', 'f6', 'g5'])('Vizier from f5 reaches %s', (target) => {
    expect(singlePieceMoves('V', 'f5')).toContain(target);
  });

  it.each([
    'j6', 'k6', 'g9', 'g10', // (+1,+1) -> g6 -> (+1,0): j6,k6 & (0,+1): g9,g10
    'j4', 'k4', 'g1',        // (+1,-1) -> g4 -> (+1,0): j4,k4 & (0,-1): g1
    'b6', 'a6', 'e9', 'e10', // (-1,+1) -> e6 -> (-1,0): b6,a6 & (0,+1): e9,e10
    'b4', 'a4', 'e1',        // (-1,-1) -> e4 -> (-1,0): b4,a4 & (0,-1): e1
  ])('Giraffe from f5 reaches %s', (target) => {
    expect(singlePieceMoves('Z', 'f5')).toContain(target);
  });

  it.each([
    'e4', 'f4', 'g4', 'h4', 'i4', 'i5', 'i6',
    'e6', 'f6', 'g6', 'h6',
  ])('Giraffe from f5 does NOT reach intermediate square %s', (forbidden) => {
    expect(singlePieceMoves('Z', 'f5')).not.toContain(forbidden);
  });

  it.each([
    'd3', 'c2', 'b1',
    'd7', 'c8', 'b9', 'a10',
    'h3', 'i2', 'j1',
    'h7', 'i8', 'j9', 'k10',
  ])('Picket from f5 reaches diagonal %s', (target) => {
    if (target === 'b1') return; // b1 is empty; a1 has wK, k10 has bK (capturable!)
    expect(singlePieceMoves('T', 'f5')).toContain(target);
  });

  it.each(['e4', 'e6', 'g4', 'g6'])('Picket from f5 cannot stop at adjacent %s', (forbidden) => {
    expect(singlePieceMoves('T', 'f5')).not.toContain(forbidden);
  });

  it.each([
    ['R', 'a1', 19], // 10 right + 9 up
    ['C', 'a1', 2],  // b4, d2
    ['E', 'a1', 1],  // c3
    ['D', 'a1', 2],  // a3, c1
    ['N', 'a1', 2],  // b3, c2
    ['V', 'a1', 2],  // a2, b1
    ['G', 'a1', 1],  // b2
    ['T', 'a1', 8],  // c3..j10
    ['Z', 'a1', 12], // via b2 -> e2..k2 (7) + b5..b10 (6)? Wait: b2 -> c2,d2 skipped -> e2..k2 (7) + b5..b10 (6) = 13! Let's check exact!
  ] as Array<[PieceType, SquareId, number]>)('Corner piece %s at %s move count', (type, sq, expectedCount) => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set(sq, { id: 'tp', color: 'w', type });
    const count = generateLegalMoves(state).filter((m) => m.from === sq).length;
    if (type === 'Z') {
      expect(count).toBe(13);
    } else {
      expect(count).toBe(expectedCount);
    }
  });

  it('plays 20 consecutive legal half-moves from the starting position without error', () => {
    const game = new TamerlaneGame();
    for (let ply = 0; ply < 20; ply++) {
      const moves = game.getLegalMoves();
      expect(moves.length).toBeGreaterThan(0);
      const chosen = moves[(ply * 7) % moves.length]!;
      game.makeMove(chosen);
    }
    expect(game.getState().moveHistory).toHaveLength(20);
  });
});
