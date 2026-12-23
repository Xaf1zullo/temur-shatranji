import { describe, expect, it } from 'vitest';
import { fromFEN, toFEN } from '../src/index.js';
import {
  BLACK_CITADEL_ID,
  TamerlaneGame,
  WHITE_CITADEL_ID,
  applyMove,
  createEmptyState,
  createInitialGameState,
  generateLegalMoves,
} from '../src/index.js';

describe('Check, Checkmate, and Stalemate Rules', () => {
  it('detects check and enforces resolving check', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a1', { id: 'wR', color: 'w', type: 'R' });
    state.board.set('f10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });

    const moves = generateLegalMoves(state);
    // White Rook on a1 can only move to f1? Wait: a1->f1 does NOT block f5..f10; Rook on a1 can't block f5..f10!
    // Only King moves off the f-file are legal
    expect(moves.every((m) => m.from === 'f5')).toBe(true);
    expect(moves.some((m) => m.to === 'f6')).toBe(false);
    expect(moves.some((m) => m.to === 'e5')).toBe(true);
  });

  it('detects checkmate and declares attacker winner', () => {
    const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('b9', { id: 'wR1', color: 'w', type: 'R' });
    state.board.set('a5', { id: 'wR2', color: 'w', type: 'R' });

    const next = applyMove(state, { from: 'a5', to: 'a10' });
    expect(next.status).toBe('checkmate');
    expect(next.winner).toBe('w');
  });

  it('stalemate causes LOSS for stalemated player by default', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', stalemateOutcome: 'loss' },
      { turn: 'w' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('j1', { id: 'wR1', color: 'w', type: 'R' });
    state.board.set('b9', { id: 'wR2', color: 'w', type: 'R' });

    // Move wR2 from b9 to b8? No: k10 trapped by j-file and rank 9 -> move wR1 from j1 to j8, wait: if wR2 is at a9 and wR1 moves to j8 -> k10 has j9?
    // Put wR1 at i1 (covers i-file) -> wait, move wR1 from i1 to j2 and put wR2 at c9?
    // Easy stalemate at k10: wR1 on j1 (controls j9, j10), move wR2 from a8 to a9 (controls i9, j9) -> k10 can't go j10, j9, k9!
    state.board.set('a8', { id: 'wR2', color: 'w', type: 'R' });
    state.board.delete('b9');
    const next = applyMove(state, { from: 'a8', to: 'a9' });
    expect(next.status).toBe('stalemate');
    expect(next.winner).toBe('w');
  });

  it('stalemate causes DRAW when stalemateOutcome=draw', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', stalemateOutcome: 'draw' },
      { turn: 'w' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('j1', { id: 'wR1', color: 'w', type: 'R' });
    state.board.set('a8', { id: 'wR2', color: 'w', type: 'R' });

    const next = applyMove(state, { from: 'a8', to: 'a9' });
    expect(next.status).toBe('stalemate');
    expect(next.winner).toBeNull();
  });
});

describe('Multiple Royals (King + Prince + Adventitious King)', () => {
  it('allows capturing non-last royal under last_royal_only without checkmate', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', royalCheckmateRule: 'last_royal_only' },
      { turn: 'w' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('f5', { id: 'bPR', color: 'b', type: 'PR' });
    state.board.set('f1', { id: 'wR', color: 'w', type: 'R' });

    const next = applyMove(state, { from: 'f1', to: 'f5' });
    expect(next.status).toBe('active');
    expect(next.capturedByWhite.some((p) => p.type === 'PR')).toBe(true);
  });

  it('main_king_always enforces check on main King even when Prince exists', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', royalCheckmateRule: 'main_king_always' },
      { turn: 'w' },
    );
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a1', { id: 'wPR', color: 'w', type: 'PR' });
    state.board.set('f10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });

    const moves = generateLegalMoves(state);
    expect(moves.some((m) => m.from === 'a1')).toBe(false); // must resolve check on main King
  });
});

describe('King Swap Rule', () => {
  it('allows swapping King with a friendly piece once when in check', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'once_when_checked' },
      { turn: 'w' },
    );
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a1', { id: 'wV', color: 'w', type: 'V' });
    state.board.set('f10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });

    const swapMove = generateLegalMoves(state).find((m) => m.kind === 'king_swap' && m.to === 'a1');
    expect(swapMove).toBeDefined();

    const s1 = applyMove(state, swapMove!);
    expect(s1.board.get('a1')?.type).toBe('K');
    expect(s1.board.get('f5')?.type).toBe('V');
    expect(s1.kingSwapUsed.w).toBe(true);

    // Cannot use King Swap a second time
    s1.turn = 'w';
    s1.board.set('a10', { id: 'bR2', color: 'b', type: 'R' });
    const swapAgain = generateLegalMoves(s1).find((m) => m.kind === 'king_swap');
    expect(swapAgain).toBeUndefined();
  });

  it('forbids King Swap onto a square that leaves the King in check', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'once_when_checked' },
      { turn: 'w' },
    );
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('f8', { id: 'wV', color: 'w', type: 'V' });
    state.board.set('f10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });

    // Swapping f5 with f8 leaves White King on f8 still in check from bR on f10 (Wait: f8 blocks f10->f5! Put bR on f1 instead)
    state.board.delete('f10');
    state.board.set('f1', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('a8', { id: 'bR2', color: 'b', type: 'R' });
    const swapToF8 = generateLegalMoves(state).find((m) => m.kind === 'king_swap' && m.to === 'f8');
    expect(swapToF8).toBeUndefined();
  });

  it('forbids King Swap when kingSwapRule=disabled', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled' },
      { turn: 'w' },
    );
    state.board.set('f5', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a1', { id: 'wV', color: 'w', type: 'V' });
    state.board.set('f10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    expect(generateLegalMoves(state).some((m) => m.kind === 'king_swap')).toBe(false);
  });
});

describe('King Swap against stalemate', () => {
  it('is offered when every other move would leave the King in check', () => {
    const state = createEmptyState({ citadelRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('f5', { id: 'wP', color: 'w', type: 'P', pawnKind: 'PD' });
    state.board.set('f6', { id: 'bP', color: 'b', type: 'P', pawnKind: 'PD' });
    state.board.set('b10', { id: 'bR', color: 'b', type: 'R' });
    state.board.set('k2', { id: 'bR2', color: 'b', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });

    const moves = generateLegalMoves(state);
    expect(moves.map((m) => [m.kind, m.to])).toEqual([['king_swap', 'f5']]);

    state.kingSwapUsed.w = true;
    expect(generateLegalMoves(state)).toEqual([]);
  });
});

describe('Exchange in the enemy citadel', () => {
  const setup = () => {
    const state = createEmptyState({}, { turn: 'w' });
    state.board.set('a9', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('f5', { id: 'wPR', color: 'w', type: 'PR' });
    state.board.set('k1', { id: 'bK', color: 'b', type: 'K' });
    return state;
  };

  it('sends the Prince into the citadel, puts the King on his square and plays on', () => {
    const next = applyMove(setup(), { from: 'a9', to: 'f5' });
    expect(next.status).toBe('active');
    expect(next.board.get(BLACK_CITADEL_ID)?.type).toBe('PR');
    expect(next.board.get('f5')?.type).toBe('K');
    expect(next.board.has('a9')).toBe(false);
  });

  it('is possible once, survives saving, and leaves the draw available', () => {
    const next = applyMove(setup(), { from: 'a9', to: 'f5' });
    const restored = fromFEN(toFEN(next));
    expect(restored.citadelExchangeUsed).toEqual({ w: true, b: false });

    restored.turn = 'w';
    restored.board.delete(BLACK_CITADEL_ID);
    restored.board.delete('f5');
    restored.board.set('a9', { id: 'wK', color: 'w', type: 'K' });
    restored.board.set('f5', { id: 'wPR', color: 'w', type: 'PR' });
    const kinds = generateLegalMoves(restored).filter((m) => m.from === 'a9').map((m) => m.kind);
    expect(kinds).toContain('citadel_enter');
    expect(kinds).not.toContain('citadel_exchange');
  });

  it('needs another royal and a King beside the enemy citadel', () => {
    const alone = setup();
    alone.board.delete('f5');
    expect(generateLegalMoves(alone).some((m) => m.kind === 'citadel_exchange')).toBe(false);
    const away = setup();
    away.board.delete('a9');
    away.board.set('d5', { id: 'wK', color: 'w', type: 'K' });
    expect(generateLegalMoves(away).some((m) => m.kind === 'citadel_exchange')).toBe(false);
  });
});

describe('Citadel Rules', () => {
  it('White King entering Black citadel (z9) triggers immediate draw', () => {
    const state = createEmptyState(
      { citadelRule: 'draw_with_adventitious_block', kingSwapRule: 'disabled' },
      { turn: 'w' },
    );
    state.board.set('a9', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k1', { id: 'bK', color: 'b', type: 'K' });

    const citMove = generateLegalMoves(state).find((m) => m.to === BLACK_CITADEL_ID);
    expect(citMove?.kind).toBe('citadel_enter');

    const s1 = applyMove(state, citMove!);
    expect(s1.status).toBe('draw_citadel');
    expect(s1.winner).toBeNull();
  });

  it('Black King entering White citadel (l2) triggers immediate draw', () => {
    const state = createEmptyState(
      { citadelRule: 'draw_with_adventitious_block', kingSwapRule: 'disabled' },
      { turn: 'b' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k2', { id: 'bK', color: 'b', type: 'K' });

    const next = applyMove(state, { from: 'k2', to: WHITE_CITADEL_ID });
    expect(next.status).toBe('draw_citadel');
    expect(next.winner).toBeNull();
  });

  it('regular King cannot enter its own citadel', () => {
    const state = createEmptyState(
      { citadelRule: 'draw_with_adventitious_block', kingSwapRule: 'disabled' },
      { turn: 'w' },
    );
    state.board.set('k2', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a10', { id: 'bK', color: 'b', type: 'K' });
    expect(generateLegalMoves(state).some((m) => m.to === WHITE_CITADEL_ID)).toBe(false);
  });

  it('Adventitious King (AK) can enter its own citadel to block enemy King', () => {
    const state = createEmptyState(
      { citadelRule: 'draw_with_adventitious_block', kingSwapRule: 'disabled' },
      { turn: 'w' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k2', { id: 'wAK', color: 'w', type: 'AK' });
    state.board.set('k3', { id: 'bK', color: 'b', type: 'K' });

    const s1 = applyMove(state, { from: 'k2', to: WHITE_CITADEL_ID });
    expect(s1.status).toBe('active');
    expect(s1.board.get(WHITE_CITADEL_ID)?.type).toBe('AK');
    // Black King at k3 can no longer enter l2
    expect(generateLegalMoves(s1).some((m) => m.to === WHITE_CITADEL_ID)).toBe(false);
  });

  it('only highest-ranking royal may enter enemy citadel for draw', () => {
    const state = createEmptyState(
      { citadelRule: 'draw_with_adventitious_block', kingSwapRule: 'disabled' },
      { turn: 'w' },
    );
    state.board.set('f2', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('a9', { id: 'wPR', color: 'w', type: 'PR' });
    state.board.set('k1', { id: 'bK', color: 'b', type: 'K' });

    expect(generateLegalMoves(state).some((m) => m.from === 'a9' && m.to === BLACK_CITADEL_ID)).toBe(
      false,
    );
  });
});

describe('Bare King, Repetition, 50-Move, Undo & Game Wrapper', () => {
  it('bareKingRule=loss_for_bare_king ends game when opponent is reduced to bare king', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', bareKingRule: 'loss_for_bare_king' },
      { turn: 'w' },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('e5', { id: 'wR', color: 'w', type: 'R' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    state.board.set('e8', { id: 'bN', color: 'b', type: 'N' });

    const s1 = applyMove(state, { from: 'e5', to: 'e8' });
    expect(s1.status).toBe('bare_king');
    expect(s1.winner).toBe('w');
  });

  it('threefold repetition triggers draw_repetition', () => {
    let state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    const game = new TamerlaneGame(state);

    // Repeat a1-b1 / k10-j10 cycle
    game.makeMove({ from: 'a1', to: 'b1' });
    game.makeMove({ from: 'k10', to: 'j10' });
    game.makeMove({ from: 'b1', to: 'a1' });
    game.makeMove({ from: 'j10', to: 'k10' });
    game.makeMove({ from: 'a1', to: 'b1' });
    game.makeMove({ from: 'k10', to: 'j10' });
    game.makeMove({ from: 'b1', to: 'a1' });
    const finalState = game.makeMove({ from: 'j10', to: 'k10' });

    expect(finalState.status).toBe('draw_repetition');
    expect(finalState.winner).toBeNull();
  });

  it('50-move rule triggers draw_fifty_move when halfMoveClock reaches 100', () => {
    const state = createEmptyState(
      { citadelRule: 'disabled', kingSwapRule: 'disabled', repetitionRule: 'disabled', fiftyMoveRule: 50 },
      { turn: 'w', halfMoveClock: 99 },
    );
    state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
    state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
    const next = applyMove(state, { from: 'a1', to: 'b1' });
    expect(next.status).toBe('draw_fifty_move');
  });

  it('TamerlaneGame supports undo, moveHistory, resign, drawByAgreement, timeout', () => {
    const game = new TamerlaneGame(createInitialGameState());
    expect(game.getLegalMoves().length).toBeGreaterThan(20);

    game.makeMove({ from: 'f3', to: 'f4' });
    game.makeMove({ from: 'f8', to: 'f7' });
    expect(game.getState().moveHistory).toHaveLength(2);

    const undone = game.undo();
    expect(undone.moveHistory).toHaveLength(1);
    expect(undone.turn).toBe('b');

    game.resign('b');
    expect(game.getState().status).toBe('resigned');
    expect(game.getState().winner).toBe('w');

    const g2 = new TamerlaneGame();
    g2.drawByAgreement();
    expect(g2.getState().status).toBe('draw_agreement');

    const g3 = new TamerlaneGame();
    g3.timeout('w');
    expect(g3.getState().status).toBe('timeout');
    expect(g3.getState().winner).toBe('b');
  });
});
