import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createEmptyState,
  generateLegalMoves,
} from '../src/index.js';
import type { Color, PawnKind, PieceType, RuleSet } from '../src/index.js';

function setupPawnTest(
  color: Color,
  pawnKind: PawnKind,
  rules: Partial<RuleSet> = {},
  pawnStage: 0 | 1 | 2 = 0,
) {
  const state = createEmptyState(
    { citadelRule: 'disabled', kingSwapRule: 'disabled', ...rules },
    { turn: color },
  );
  state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
  state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
  const from = color === 'w' ? 'e9' : 'e2';
  const to = color === 'w' ? 'e10' : 'e1';
  state.board.set(from, {
    id: `${color}_p`,
    color,
    type: 'P',
    pawnKind,
    pawnStage: pawnKind === 'PP' ? pawnStage : undefined,
    restingAtEnd: false,
  });
  return { state, from, to };
}

describe('All 11 Pawn Promotions (White & Black)', () => {
  const typedPromotions: Array<[PawnKind, PieceType]> = [
    ['PD', 'D'],
    ['PC', 'C'],
    ['PE', 'E'],
    ['PG', 'G'],
    ['PK', 'PR'],
    ['PV', 'V'],
    ['PZ', 'Z'],
    ['PT', 'T'],
    ['PN', 'N'],
    ['PRK', 'R'],
  ];

  it.each(typedPromotions)('White %s promotes to %s on rank 10', (pawnKind, expected) => {
    const { state, from, to } = setupPawnTest('w', pawnKind);
    const next = applyMove(state, { from, to });
    expect(next.board.get(to)?.type).toBe(expected);
    expect(next.board.get(to)?.color).toBe('w');
  });

  it.each(typedPromotions)('Black %s promotes to %s on rank 1', (pawnKind, expected) => {
    const { state, from, to } = setupPawnTest('b', pawnKind);
    const next = applyMove(state, { from, to });
    expect(next.board.get(to)?.type).toBe(expected);
    expect(next.board.get(to)?.color).toBe('b');
  });

  it.each(typedPromotions)('White %s promotes via diagonal capture on rank 10', (pawnKind, expected) => {
    const { state, from } = setupPawnTest('w', pawnKind);
    state.board.set('f10', { id: 'bV', color: 'b', type: 'V' });
    const next = applyMove(state, { from, to: 'f10' });
    expect(next.board.get('f10')?.type).toBe(expected);
    expect(next.capturedByWhite).toHaveLength(1);
  });
});

describe('Pawn of Pawns (PP) Multi-Stage Rules & Variants', () => {
  it('Stage 0: entering rank 10 sets restingAtEnd=true and makes it immune to capture', () => {
    const { state, from, to } = setupPawnTest('w', 'PP');
    state.board.set('e8', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('d10', { id: 'bR2', color: 'b', type: 'R' });
    const s1 = applyMove(state, { from, to });
    const resting = s1.board.get(to);
    expect(resting?.restingAtEnd).toBe(true);
    expect(resting?.pawnStage).toBe(0);

    // Black Rook at d10 cannot capture the resting PP at e10
    const blackMoves = generateLegalMoves(s1);
    expect(blackMoves.some((m) => m.from === 'd10' && m.to === 'e10')).toBe(false);
  });

  it('Stage 1: resting PP can jump to a square that forks two enemy pieces', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('a10', {
      id: 'w_pp',
      color: 'w',
      type: 'P',
      pawnKind: 'PP',
      pawnStage: 0,
      restingAtEnd: true,
    });
    // Two enemy pieces on d6 and f6 -> jumping to e5 forks both!
    state.board.set('d6', { id: 'bN1', color: 'b', type: 'N' });
    state.board.set('f6', { id: 'bC1', color: 'b', type: 'C' });

    const ppMoves = generateLegalMoves(state).filter((m) => m.from === 'a10');
    const forkJump = ppMoves.find((m) => m.to === 'e5' && m.kind === 'pawn_of_pawns_jump');
    expect(forkJump).toBeDefined();

    const s1 = applyMove(state, forkJump!);
    const jumped = s1.board.get('e5');
    expect(jumped?.restingAtEnd).toBe(false);
    expect(jumped?.pawnStage).toBe(1);
  });

  it('Stage 1: resting PP jump displaces a non-royal piece occupying target square', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('a10', {
      id: 'w_pp',
      color: 'w',
      type: 'P',
      pawnKind: 'PP',
      pawnStage: 0,
      restingAtEnd: true,
    });
    state.board.set('d6', { id: 'bN1', color: 'b', type: 'N' });
    state.board.set('f6', { id: 'bC1', color: 'b', type: 'C' });
    state.board.set('e5', { id: 'bV1', color: 'b', type: 'V' });

    const s1 = applyMove(state, { from: 'a10', to: 'e5' });
    expect(s1.board.get('e5')?.id).toBe('w_pp');
    expect(s1.capturedByWhite.some((p) => p.id === 'bV1')).toBe(true);
  });

  it('Stage 1: resting PP cannot jump onto a square occupied by any royal piece', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('e5', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('a10', {
      id: 'w_pp',
      color: 'w',
      type: 'P',
      pawnKind: 'PP',
      pawnStage: 0,
      restingAtEnd: true,
    });
    state.board.set('d6', { id: 'bN1', color: 'b', type: 'N' });
    state.board.set('f6', { id: 'bC1', color: 'b', type: 'C' });

    const ppMoves = generateLegalMoves(state).filter((m) => m.from === 'a10');
    expect(ppMoves.some((m) => m.to === 'e5')).toBe(false);
  });

  it('Stage 1: resting PP can jump to attack a trapped enemy piece with no escape', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('a10', {
      id: 'w_pp',
      color: 'w',
      type: 'P',
      pawnKind: 'PP',
      pawnStage: 0,
      restingAtEnd: true,
    });
    // Black Vizier at k9 boxed in by friendly pawns on j9, k8, k10
    state.board.set('k9', { id: 'bV', color: 'b', type: 'V' });
    state.board.set('j9', { id: 'bP1', color: 'b', type: 'P', pawnKind: 'PRK' });
    state.board.set('k8', { id: 'bP2', color: 'b', type: 'P', pawnKind: 'PRK' });

    const ppMoves = generateLegalMoves(state).filter((m) => m.from === 'a10');
    expect(ppMoves.some((m) => m.to === 'j8' && m.kind === 'pawn_of_pawns_jump')).toBe(true);
  });

  it('Stage 1: resting PP cannot jump at a piece that has a safe square to go to', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('a10', {
      id: 'w_pp', color: 'w', type: 'P', pawnKind: 'PP', pawnStage: 0, restingAtEnd: true,
    });
    state.board.set('k9', { id: 'bV', color: 'b', type: 'V' });
    state.board.set('j9', { id: 'bP1', color: 'b', type: 'P', pawnKind: 'PRK' });
    const canJump = () =>
      generateLegalMoves(state).some((m) => m.from === 'a10' && m.to === 'j8');

    // k8 is empty and safe: the Vizier escapes there
    expect(canJump()).toBe(false);
    // A Rook covering the empty k8 leaves it no escape
    state.board.set('k2', { id: 'wR', color: 'w', type: 'R' });
    expect(canJump()).toBe(true);
  });

  it('Stage 2: a teleport is played over the last-rank square that was chosen', () => {
    const { state, from } = setupPawnTest('w', 'PP', {}, 1);
    const file = from[0]!;
    const right = `${String.fromCharCode(file.charCodeAt(0) + 1)}10`;
    state.board.set(right, { id: 'bR', color: 'b', type: 'R' });
    const teleports = generateLegalMoves(state).filter((m) => m.kind === 'pawn_of_pawns_teleport');
    expect(teleports.map((m) => m.via).sort()).toEqual([`${file}10`, right].sort());
    for (const move of teleports) {
      expect(applyMove(state, move).board.has(right)).toBe(move.via !== right);
    }
  });

  it('Stage 2: second arrival at far rank teleports PP to f3 (f8 for Black) at pawnStage=2', () => {
    const { state, from } = setupPawnTest('w', 'PP', {}, 1);
    const move = generateLegalMoves(state).find((m) => m.from === from && m.kind === 'pawn_of_pawns_teleport');
    expect(move).toBeDefined();
    expect(move?.to).toBe('f3');

    const s1 = applyMove(state, move!);
    const pp = s1.board.get('f3');
    expect(pp?.pawnKind).toBe('PP');
    expect(pp?.pawnStage).toBe(2);
    expect(s1.board.has('e10')).toBe(false);
  });

  it('Stage 3: third arrival at far rank promotes PP into Adventitious King (AK)', () => {
    const { state, from, to } = setupPawnTest('w', 'PP', {}, 2);
    const s1 = applyMove(state, { from, to });
    const ak = s1.board.get(to);
    expect(ak?.type).toBe('AK');
    expect(ak?.color).toBe('w');
  });

  it('Variant direct_adventitious promotes PP to AK on first arrival', () => {
    const { state, from, to } = setupPawnTest('w', 'PP', {
      pawnOfPawnsVariant: 'direct_adventitious',
    });
    const s1 = applyMove(state, { from, to });
    expect(s1.board.get(to)?.type).toBe('AK');
  });

  it('Variant promotes_to_vizier promotes PP to Vizier (V) on first arrival', () => {
    const { state, from, to } = setupPawnTest('b', 'PP', {
      pawnOfPawnsVariant: 'promotes_to_vizier',
    });
    const s1 = applyMove(state, { from, to });
    expect(s1.board.get(to)?.type).toBe('V');
  });
});
