import { describe, expect, it } from 'vitest';
import {
  BLACK_CITADEL_ID,
  WHITE_CITADEL_ID,
  allMainSquareIds,
  allSquareIds,
  coordToSquareId,
  createInitialGameState,
  fromFEN,
  isCitadelId,
  isMainCoord,
  isValidSquareId,
  squareIdToCoord,
  toFEN,
} from '../src/index.js';

describe('Coordinates & Board Geometry', () => {
  it('has 110 main squares and 112 total squares including citadels', () => {
    expect(allMainSquareIds()).toHaveLength(110);
    expect(allSquareIds()).toHaveLength(112);
  });

  it.each([
    [0, 0, 'a1'],
    [10, 0, 'k1'],
    [5, 1, 'f2'],
    [0, 9, 'a10'],
    [10, 9, 'k10'],
    [11, 1, WHITE_CITADEL_ID],
    [-1, 8, BLACK_CITADEL_ID],
  ])('maps coord (%i, %i) <-> %s', (file, rank, sq) => {
    expect(coordToSquareId({ file, rank })).toBe(sq);
    expect(squareIdToCoord(sq)).toEqual({ file, rank });
  });

  it('rejects out-of-bounds main coords and invalid square IDs', () => {
    expect(isMainCoord(-1, 0)).toBe(false);
    expect(isMainCoord(11, 0)).toBe(false);
    expect(isMainCoord(0, -1)).toBe(false);
    expect(isMainCoord(0, 10)).toBe(false);
    expect(isValidSquareId('l1')).toBe(false);
    expect(isValidSquareId('a11')).toBe(false);
    expect(isValidSquareId('m2')).toBe(false);
    expect(isCitadelId(WHITE_CITADEL_ID)).toBe(true);
    expect(isCitadelId(BLACK_CITADEL_ID)).toBe(true);
    expect(isCitadelId('f2')).toBe(false);
  });

  it('throws on invalid coordToSquareId or squareIdToCoord', () => {
    expect(() => coordToSquareId({ file: 11, rank: 5 })).toThrow();
    expect(() => squareIdToCoord('z1')).toThrow();
  });
});

describe('Initial Board Setup (Masculine & Feminine)', () => {
  it('places 28 White and 28 Black pieces (56 total) on initial board', () => {
    const state = createInitialGameState();
    let white = 0;
    let black = 0;
    for (const p of state.board.values()) {
      if (p.color === 'w') white++;
      else black++;
    }
    expect(white).toBe(28);
    expect(black).toBe(28);
    expect(state.turn).toBe('w');
    expect(state.status).toBe('active');
    expect(state.inCheck).toBeNull();
  });

  it.each([
    ['a1', 'w', 'E'],
    ['c1', 'w', 'C'],
    ['e1', 'w', 'D'],
    ['g1', 'w', 'D'],
    ['i1', 'w', 'C'],
    ['k1', 'w', 'E'],
    ['a2', 'w', 'R'],
    ['b2', 'w', 'N'],
    ['c2', 'w', 'T'],
    ['d2', 'w', 'Z'],
    ['e2', 'w', 'G'],
    ['f2', 'w', 'K'],
    ['g2', 'w', 'V'],
    ['h2', 'w', 'Z'],
    ['i2', 'w', 'T'],
    ['j2', 'w', 'N'],
    ['k2', 'w', 'R'],
    ['f9', 'b', 'K'],
    ['e9', 'b', 'V'],
    ['g9', 'b', 'G'],
    ['a10', 'b', 'E'],
    ['k10', 'b', 'E'],
  ])('masculine setup places %s as %s %s', (sq, color, type) => {
    const state = createInitialGameState({ startingArray: 'masculine' });
    const piece = state.board.get(sq);
    expect(piece).toBeDefined();
    expect(piece?.color).toBe(color);
    expect(piece?.type).toBe(type);
  });

  it.each([
    ['a3', 'w', 'PP'],
    ['b3', 'w', 'PD'],
    ['c3', 'w', 'PC'],
    ['d3', 'w', 'PE'],
    ['e3', 'w', 'PG'],
    ['f3', 'w', 'PK'],
    ['g3', 'w', 'PV'],
    ['h3', 'w', 'PZ'],
    ['i3', 'w', 'PT'],
    ['j3', 'w', 'PN'],
    ['k3', 'w', 'PRK'],
    ['k8', 'b', 'PP'],
    ['f8', 'b', 'PK'],
    ['a8', 'b', 'PRK'],
  ])('places typed pawn at %s (%s %s)', (sq, color, pawnKind) => {
    const state = createInitialGameState();
    const piece = state.board.get(sq);
    expect(piece?.color).toBe(color);
    expect(piece?.type).toBe('P');
    expect(piece?.pawnKind).toBe(pawnKind);
  });

  it('feminine array puts the royal group on the first rank, its pawn in front of the King', () => {
    const { board } = createInitialGameState({ startingArray: 'feminine' });
    const row = (rank: number) => [...'abcdefghijk'].map((f) => board.get(`${f}${rank}`)?.type ?? '.').join('');
    expect(row(1)).toBe('E.C.GKV.C.E');
    expect(row(2)).toBe('RNTZDPDZTNR');
    expect(row(3)).toBe('PPPPP.PPPPP');
    expect(row(10)).toBe('E.C.VKG.C.E');
    expect(board.get('f2')?.pawnKind).toBe('PK');
    expect(board.get('f9')?.pawnKind).toBe('PK');
    expect(board.get('f9')?.color).toBe('b');
    expect(board.size).toBe(56);
  });
});

describe('FEN Serialization & Deserialization', () => {
  it('round-trips the initial position cleanly', () => {
    const s1 = createInitialGameState();
    const fen = toFEN(s1);
    const s2 = fromFEN(fen);
    expect(toFEN(s2)).toBe(fen);
    expect(s2.board.size).toBe(56);
    expect(s2.turn).toBe('w');
  });

  it('round-trips citadels, Prince, Adventitious King, resting PP, and swap flags', () => {
    const state = createInitialGameState();
    state.board.set(WHITE_CITADEL_ID, { id: 'b_AK_99', color: 'b', type: 'AK' });
    state.board.set('f5', { id: 'w_PR_98', color: 'w', type: 'PR' });
    state.board.set('a10', {
      id: 'w_PP_97',
      color: 'w',
      type: 'P',
      pawnKind: 'PP',
      pawnStage: 0,
      restingAtEnd: true,
    });
    state.kingSwapUsed.w = true;
    state.turn = 'b';
    state.halfMoveClock = 17;
    state.fullMoveNumber = 24;

    const fen = toFEN(state);
    const restored = fromFEN(fen);
    expect(restored.board.get(WHITE_CITADEL_ID)?.type).toBe('AK');
    expect(restored.board.get('f5')?.type).toBe('PR');
    expect(restored.board.get('a10')?.restingAtEnd).toBe(true);
    expect(restored.kingSwapUsed).toEqual({ w: true, b: false });
    expect(restored.turn).toBe('b');
    expect(restored.halfMoveClock).toBe(17);
    expect(restored.fullMoveNumber).toBe(24);
  });

  it('rejects malformed FEN strings', () => {
    expect(() => fromFEN('invalid fen')).toThrow();
    expect(() => fromFEN('11/11/11 -:- w WB 0 1')).toThrow();
    expect(() => fromFEN('11/11/11/11/11/11/11/11/11/11 -:- x WB 0 1')).toThrow();
  });
});
