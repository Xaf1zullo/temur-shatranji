import { describe, expect, it } from 'vitest';
import {
  TamerlaneGame,
  createEmptyState,
  generateLegalMoves,
  type Color,
  type GameState,
  type Piece,
} from '@temur/engine';
import { describeHint, describePiece, explainEnd, explainSituation } from '../src/coach';
import { EXERCISES, playExercise, startExercise, type Exercise } from '../src/lesson';
import { uz } from '../src/i18n';

/** The fewest moves that solve an exercise, or Infinity within the limit */
function shortest(exercise: Exercise, state: GameState, limit: number): number {
  if (limit === 0) return Infinity;
  let best = Infinity;
  for (const move of generateLegalMoves(state)) {
    const next = playExercise(exercise, state, move);
    best = Math.min(best, next.solved ? 1 : 1 + shortest(exercise, next.state, limit - 1));
  }
  return best;
}

describe('Lesson', () => {
  it.each(EXERCISES)('$id can be solved in exactly the moves it allows', (exercise) => {
    expect(shortest(exercise, startExercise(exercise), exercise.moves)).toBe(exercise.moves);
    expect(uz.lesson.steps[exercise.id].text).toBeTruthy();
  });
});

const position = (turn: Color, pieces: Record<string, Omit<Piece, 'id' | 'color'> & { color?: Color }>) => {
  const state = createEmptyState({}, { turn });
  for (const [sq, piece] of Object.entries(pieces)) state.board.set(sq, { id: sq, color: 'w', ...piece });
  return new TamerlaneGame(state);
};
const K = { type: 'K' } as const;
const bK = { type: 'K', color: 'b' } as const;
const tip = (game: TamerlaneGame, canMove = true) =>
  explainSituation(game.getState(), game.getLegalMoves(), canMove);

describe('Coach', () => {
  it('says how the selected piece moves and what a pawn becomes', () => {
    const game = new TamerlaneGame();
    const line = (sq: string) =>
      describePiece(game.getState().board.get(sq)!, game.getLegalMoves().filter((m) => m.from === sq));
    expect(line('d2')).toBe('Jirafa: 1 katak qiyalab, keyin toʻgʻriga kamida 3 katak. Sakramaydi. Hozir yoʻli yopiq.');
    expect(line('j3')).toBe('Ot piyodasi: oldinga 1 katak, qiyalab uradi. Oxirgi qatorda Otga aylanadi.');
    expect(line('a3')).toMatch(/3 marta yetsa, Sunʼiy Shoh boʻladi/);
    expect(tip(game)).toBeNull();
  });

  it('explains check, with the swap only while it is left', () => {
    const game = position('w', { f1: K, k10: bK, f8: { type: 'R', color: 'b' }, a4: { type: 'G' } });
    game.getState().inCheck = 'w';
    expect(tip(game)).toMatch(/^Shox!.*almashtiring/);
    expect(tip(game, false)).toBeNull();
    game.getState().kingSwapUsed.w = true;
    expect(tip(game)).toBe(uz.coach.check);
  });

  it('explains the citadels to the side that can enter and to the side that is threatened', () => {
    const open = position('w', { a8: K, k10: bK });
    expect(tip(open)).toBe(uz.coach.citadelOpen);
    const threat = position('b', { a8: K, k10: bK });
    expect(tip(threat)).toBe(uz.coach.citadelThreat);
    const exchange = position('w', { a8: K, e5: { type: 'PR' }, k10: bK });
    expect(tip(exchange)).toContain(uz.coach.citadelExchange);
  });

  it('explains what just happened, also after the reply to it', () => {
    const game = position('w', { a1: K, k10: bK, e9: { type: 'P', pawnKind: 'PK' }, j5: { type: 'R', color: 'b' } });
    game.makeMove({ from: 'e9', to: 'e10' });
    expect(tip(game, false)).toMatch(/Oqlarda yana bir shoh paydo boʻldi: Shahzoda/);
    game.makeMove({ from: 'k10', to: 'k9' });
    expect(tip(game)).toMatch(/Shahzoda/);
    game.makeMove({ from: 'a1', to: 'a2' });
    game.makeMove({ from: 'j5', to: 'j6' });
    expect(tip(game)).toBeNull();
  });

  it('words a hint with its reason', () => {
    const hint = (game: TamerlaneGame, from: string, to: string) =>
      describeHint(game.getState(), game.getLegalMoves().find((m) => m.from === from && m.to === to)!);
    const game = position('w', {
      a1: K, k10: bK, d5: { type: 'R' }, d9: { type: 'N', color: 'b' }, h5: { type: 'R', color: 'b' },
    });
    expect(hint(game, 'd5', 'd9')).toBe('Ruxni d9 ga yuring. Raqib donasini olasiz: Ot.');
    expect(hint(game, 'd5', 'd3')).toBe('Ruxni d3 ga yuring. U hujum ostida edi, bu katak xavfsiz.');
    expect(hint(game, 'a1', 'b2')).toBe('Shohni b2 ga yuring.');
    const citadel = position('w', { a8: K, k10: bK });
    expect(hint(citadel, 'a8', 'z9')).toBe('Shohni qalʼaga kiriting. Shunda yutqazmaysiz, oʻyin durang boʻladi.');
  });

  it('says in a sentence why the game ended', () => {
    const game = position('w', { a8: K, k10: bK });
    expect(explainEnd(game.makeMove({ from: 'a8', to: 'z9' }))).toMatch(/^Oqlarning shohi raqib qalʼasiga kirdi/);
    const other = new TamerlaneGame();
    expect(explainEnd(other.resign('w'))).toBe('Oqlar taslim boʻldi.');
    const texts = Object.values(uz.game.endings).concat(Object.values(uz.coach));
    const known = /\{(?!(loser|mover|side|piece|to|taken|becomes|number|hint)\})/;
    for (const text of texts) expect(text).not.toMatch(known);
  });
});
