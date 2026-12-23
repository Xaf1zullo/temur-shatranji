import { describe, expect, it } from 'vitest';
import { createEmptyState, generateLegalMoves } from '../src/index.js';
import type { Color, Piece, PieceType, SquareId } from '../src/index.js';

function place(
  pieces: Array<[SquareId, Color, PieceType]>,
  turn: Color = 'w',
) {
  const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn });
  let id = 1;
  for (const [sq, color, type] of pieces) {
    const piece: Piece =
      type === 'P'
        ? { id: `${color}_${id++}`, color, type, pawnKind: 'PRK' }
        : { id: `${color}_${id++}`, color, type };
    state.board.set(sq, piece);
  }
  return state;
}

describe('Piece Movement Rules (All 13 Piece Types)', () => {
  describe('King (K), Prince (PR), Adventitious King (AK)', () => {
    it.each(['K', 'PR', 'AK'] as const)('%s moves 1 square in all 8 directions from center', (type) => {
      const state = place([
        ['f5', 'w', type],
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
      ]);
      // When testing K itself, avoid putting two white Ks
      if (type === 'K') state.board.delete('a1');
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['e4', 'e5', 'e6', 'f4', 'f6', 'g4', 'g5', 'g6'].sort());
    });

    it('King has only 3 moves from corner a1', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
      ]);
      const targets = generateLegalMoves(state).map((m) => m.to).sort();
      expect(targets).toEqual(['a2', 'b1', 'b2']);
    });

    it('King cannot move into an attacked square', () => {
      const state = place([
        ['f5', 'w', 'K'],
        ['e10', 'b', 'R'],
        ['k10', 'b', 'K'],
      ]);
      const targets = generateLegalMoves(state).map((m) => m.to);
      expect(targets).not.toContain('e4');
      expect(targets).not.toContain('e5');
      expect(targets).not.toContain('e6');
    });
  });

  describe('General / Ferz (G)', () => {
    it('moves 1 square diagonally only', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'G'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['e4', 'e6', 'g4', 'g6']);
    });

    it('can capture enemy diagonally and is blocked by ally', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'G'],
        ['e4', 'w', 'V'],
        ['g6', 'b', 'V'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['e6', 'g4', 'g6']);
    });
  });

  describe('Vizier / Wazir (V)', () => {
    it('moves 1 square orthogonally only', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'V'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['e5', 'f4', 'f6', 'g5']);
    });

    it('cannot move diagonally', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'V'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to);
      expect(targets).not.toContain('e4');
      expect(targets).not.toContain('g6');
    });
  });

  describe('Rook (R)', () => {
    it('slides along all 4 orthogonal directions on 11x10 board', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'R'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to);
      // 10 horizontal (a5..e5, g5..k5) + 9 vertical (f1..f4, f6..f10) = 19
      expect(targets).toHaveLength(19);
    });

    it('stops before ally and captures first enemy', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'R'],
        ['f7', 'w', 'V'],
        ['h5', 'b', 'V'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to);
      expect(targets).toContain('f6');
      expect(targets).not.toContain('f7');
      expect(targets).not.toContain('f8');
      expect(targets).toContain('h5');
      expect(targets).not.toContain('i5');
    });
  });

  describe('Knight (N)', () => {
    it('jumps in (2,1) L-shape over surrounding pieces', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'N'],
        ['f6', 'w', 'P'],
        ['e5', 'b', 'P'],
        ['g5', 'w', 'P'],
        ['f4', 'w', 'P'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['d4', 'd6', 'e3', 'e7', 'g3', 'g7', 'h4', 'h6'].sort());
    });
  });

  describe('Camel (C)', () => {
    it('leaps (3,1) in all 8 directions from center f5', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'C'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['c4', 'c6', 'e2', 'e8', 'g2', 'g8', 'i4', 'i6'].sort());
    });

    it('jumps over blocking pieces and captures enemy on landing square', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'C'],
        ['g5', 'w', 'R'],
        ['h5', 'b', 'R'],
        ['i6', 'b', 'V'],
        ['c4', 'w', 'V'],
      ]);
      const moves = generateLegalMoves(state).filter((m) => m.from === 'f5');
      const captureMove = moves.find((m) => m.to === 'i6');
      expect(captureMove?.kind).toBe('capture');
      expect(moves.map((m) => m.to)).not.toContain('c4');
    });
  });

  describe('Elephant (E)', () => {
    it('leaps exactly (2,2) diagonally', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'E'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['d3', 'd7', 'h3', 'h7']);
    });

    it('jumps over pieces on the intermediate (1,1) square', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'E'],
        ['e4', 'w', 'R'],
        ['g6', 'b', 'R'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['d3', 'd7', 'h3', 'h7']);
    });
  });

  describe('Dabbaba / War Engine (D)', () => {
    it('leaps exactly (2,0) orthogonally', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'D'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['d5', 'f3', 'f7', 'h5']);
    });

    it('jumps over adjacent pieces and captures enemy at distance 2', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'D'],
        ['f6', 'w', 'R'],
        ['f7', 'b', 'N'],
        ['d5', 'w', 'N'],
      ]);
      const moves = generateLegalMoves(state).filter((m) => m.from === 'f5');
      expect(moves.find((m) => m.to === 'f7')?.kind).toBe('capture');
      expect(moves.map((m) => m.to)).not.toContain('d5');
    });
  });

  describe('Picket / Scout (T)', () => {
    it('slides diagonally at least 2 squares (cannot stop at step 1)', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'T'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to);
      // Adjacent diagonals must NOT be legal destinations
      expect(targets).not.toContain('e4');
      expect(targets).not.toContain('e6');
      expect(targets).not.toContain('g4');
      expect(targets).not.toContain('g6');
      // Distance >= 2 diagonals MUST be included
      expect(targets).toContain('d3');
      expect(targets).toContain('b1');
      expect(targets).toContain('h7');
      expect(targets).toContain('j9');
    });

    it('is completely blocked on a ray if step 1 diagonal square is occupied', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['f5', 'w', 'T'],
        ['g6', 'b', 'P'],
        ['e4', 'w', 'P'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'f5')
        .map((m) => m.to);
      expect(targets).not.toContain('g6');
      expect(targets).not.toContain('h7');
      expect(targets).not.toContain('d3');
      expect(targets).toContain('h3');
      expect(targets).toContain('d7');
    });
  });

  describe('Giraffe (Z)', () => {
    it('moves 1 step diagonally then at least 3 squares orthogonally outward', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['d2', 'w', 'Z'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'd2')
        .map((m) => m.to);
      // Diagonal (+1,+1) -> e3, then (+1,0) steps 1(f3), 2(g3), 3(h3)..k3
      expect(targets).not.toContain('e3');
      expect(targets).not.toContain('f3');
      expect(targets).not.toContain('g3');
      expect(targets).toContain('h3');
      expect(targets).toContain('k3');
      // Diagonal (+1,+1) -> e3, then (0,+1) steps 1(e4), 2(e5), 3(e6)..e10
      expect(targets).not.toContain('e4');
      expect(targets).not.toContain('e5');
      expect(targets).toContain('e6');
      expect(targets).toContain('e10');
      // Diagonal (-1,+1) -> c3, then (0,+1) -> c6..c10
      expect(targets).toContain('c6');
    });

    it('cannot jump over a piece on the initial diagonal square', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['d2', 'w', 'Z'],
        ['e3', 'b', 'P'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'd2')
        .map((m) => m.to);
      expect(targets).not.toContain('h3');
      expect(targets).not.toContain('e6');
      // Other diagonal rays still work
      expect(targets).toContain('c6');
    });

    it('cannot jump over pieces on orthogonal step 1 or step 2', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['d2', 'w', 'Z'],
        ['g3', 'w', 'P'], // step 2 on (+1,0) after e3
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'd2')
        .map((m) => m.to);
      expect(targets).not.toContain('h3');
      expect(targets).not.toContain('i3');
      // Vertical branch from e3 (e4, e5 clear -> e6..e10) still open
      expect(targets).toContain('e6');
    });

    it('captures enemy on step 3+ and stops there', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['d2', 'w', 'Z'],
        ['i3', 'b', 'N'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'd2')
        .map((m) => m.to);
      expect(targets).toContain('h3');
      expect(targets).toContain('i3');
      expect(targets).not.toContain('j3');
    });
  });

  describe('Pawns (P)', () => {
    it('moves 1 square forward only (no 2-square initial push)', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['c3', 'w', 'P'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'c3')
        .map((m) => m.to);
      expect(targets).toEqual(['c4']);
    });

    it('captures diagonally forward only', () => {
      const state = place([
        ['a1', 'w', 'K'],
        ['k10', 'b', 'K'],
        ['c3', 'w', 'P'],
        ['b4', 'b', 'P'],
        ['c4', 'b', 'P'],
        ['d4', 'w', 'P'],
      ]);
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'c3')
        .map((m) => m.to);
      expect(targets).toEqual(['b4']);
    });

    it('Black pawns move downward from rank 8 to rank 7', () => {
      const state = place(
        [
          ['a1', 'w', 'K'],
          ['k10', 'b', 'K'],
          ['d8', 'b', 'P'],
          ['e7', 'w', 'N'],
        ],
        'b',
      );
      const targets = generateLegalMoves(state)
        .filter((m) => m.from === 'd8')
        .map((m) => m.to)
        .sort();
      expect(targets).toEqual(['d7', 'e7']);
    });
  });
});
