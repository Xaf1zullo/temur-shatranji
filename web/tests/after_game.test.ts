import { describe, expect, it } from 'vitest';
import { TamerlaneGame, createEmptyState, toFEN, type GameState, type Move } from '@temur/engine';
import { findMistake, type ReviewRequest } from '../src/ai/review';
import { addResult, describeResults, restoreBotResults } from '../src/botResults';
import { describeMistake } from '../src/coach';
import { gamePositions } from '../src/positions';
import { PUZZLES, puzzleOf, restorePuzzleRecord, solvedOn, streakOn, today } from '../src/puzzles';
import { solverBoard, winsAtOnce, winsInTwo } from '../scripts/solver';

function review(request: ReviewRequest) {
  const work = findMistake(request);
  let last = 0;
  for (;;) {
    const next = work.next();
    if (next.done) return next.value;
    expect(next.value).toBeGreaterThan(last);
    expect(next.value).toBeLessThanOrEqual(1);
    last = next.value;
  }
}

/** Rooks against Rooks; White moves the d5 Rook to where it can be taken for nothing */
function blunder(): GameState {
  const state = createEmptyState({}, { turn: 'w' });
  for (const [sq, color, type] of [
    ['a1', 'w', 'K'], ['k10', 'b', 'K'], ['d5', 'w', 'R'], ['h9', 'b', 'R'], ['c1', 'w', 'N'], ['i10', 'b', 'N'],
  ] as const) {
    state.board.set(sq, { id: sq, color, type });
  }
  const game = new TamerlaneGame(state);
  for (const [from, to] of [['a1', 'a2'], ['k10', 'k9'], ['d5', 'd9'], ['h9', 'd9']] as const) {
    game.makeMove({ from, to });
  }
  return game.resign('w');
}

describe('Review of a finished game', () => {
  it('finds the move that gave a piece away, and says what it cost', () => {
    const state = blunder();
    const positions = gamePositions(state)!;
    const request = { fens: positions.map(toFEN), drawn: false };
    const mistake = review({ ...request, color: 'w' })!;
    expect(mistake.ply).toBe(2);
    expect(mistake.better.to).not.toBe('d9');
    expect(mistake.punishment).toMatchObject({ from: 'h9', to: 'd9' });
    const text = describeMistake(state, positions, mistake, true);
    expect(text).toMatch(/^Oqlar\. Eng katta xato 2-yurishda: Rux d9 ga bordi\. .*Rux yoʻqoladi\. Yaxshisi: /);
    expect(review({ ...request, color: 'b' })).toBeNull();
  }, 20_000);

  it('rebuilds the positions of an online game from its moves', () => {
    const game = new TamerlaneGame();
    game.makeMove({ from: 'f3', to: 'f4' });
    const state = game.makeMove({ from: 'f8', to: 'f7' });
    const online = { ...TamerlaneGame.fromFEN(toFEN(state)).getState(), moveHistory: state.moveHistory };
    expect(gamePositions(online)!.map(toFEN)).toEqual(gamePositions(state)!.map(toFEN));
    const broken = { ...online, moveHistory: [{ ...state.moveHistory[0]!, move: { from: 'f3', to: 'f9' } as Move }] };
    expect(gamePositions(broken)).toBeNull();
  });
});

describe('Results against the bot', () => {
  it('are counted for each level and survive damaged storage', () => {
    let results = restoreBotResults({ easy: { wins: 2, draws: -1, losses: 'x' }, hard: null });
    results = addResult(results, 'easy', 'b', 'b');
    results = addResult(results, 'easy', 'w', 'b');
    results = addResult(results, 'medium', null, 'w');
    expect(describeResults(results, 'easy')).toBe('Oson: 3 gʻalaba, 0 durang, 1 magʻlubiyat');
    expect(results.medium).toEqual({ wins: 0, draws: 1, losses: 0 });
    expect(describeResults(results, 'hard')).toBeNull();
  });
});

describe('Daily puzzles', () => {
  it('each have exactly one solution, which wins by the rules', () => {
    for (const { fen, moves } of PUZZLES) {
      const game = TamerlaneGame.fromFEN(fen);
      const board = solverBoard(game.getState());
      const once = winsAtOnce(board).length;
      expect(moves.length === 1 ? once : once + winsInTwo(board).length, fen).toBe(1);
      if (moves.length === 3) expect(once, fen).toBe(0);
      for (const move of moves) game.makeMove(move as Move);
      expect(game.getState().winner, fen).toBe('w');
    }
    expect(new Set(PUZZLES.map((p) => p.fen)).size).toBe(PUZZLES.length);
  }, 60_000);

  it('change at the player’s midnight and count days in a row', () => {
    const evening = today(new Date(2026, 5, 1, 23, 59));
    expect(today(new Date(2026, 5, 2, 0, 1))).toBe(evening + 1);
    expect(puzzleOf(evening)).not.toBe(puzzleOf(evening + 1));
    let record = solvedOn(restorePuzzleRecord('x'), 100);
    record = solvedOn(solvedOn(record, 101), 101);
    expect(record).toEqual({ lastSolved: 101, streak: 2 });
    expect([streakOn(record, 102), streakOn(record, 103)]).toEqual([2, 0]);
  });
});
