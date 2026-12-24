import { describe, expect, it } from 'vitest';
import {
  TamerlaneGame,
  allMainSquareIds,
  boardPositionKey,
  createEmptyState,
  generateLegalMoves,
  isSideInCheck,
  type Color,
  type GameState,
  type Move,
  type PawnKind,
  type Piece,
  type PieceType,
} from '@temur/engine';
import { CELLS, FastBoard, KINDS, describeMove } from '../src/ai/fastBoard';

const VALUES = Int16Array.from({ length: 64 * CELLS }, (_, i) => (i * 7919) % 501);
const PIECE_VALUES = Int16Array.from({ length: KINDS }, (_, i) => i * 10);
const fast = (state: GameState) => new FastBoard(state, VALUES, PIECE_VALUES);

/** Repeatable random numbers */
function randomFrom(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >> 8) % n;
  };
}

const SPECIAL = new Set(['king_swap', 'citadel_exchange', 'pawn_of_pawns_teleport']);
const engineMoves = (moves: Move[]) =>
  moves
    .map((m) => `${m.from} ${m.to} ${m.kind === 'pawn_of_pawns_teleport' ? m.via : ''} ${SPECIAL.has(m.kind) ? m.kind : ''}`)
    .sort();
const describeAs = (board: FastBoard, move: number) => {
  const d = describeMove(board, move);
  return `${d.from} ${d.to} ${d.via ?? ''} ${d.kind ?? ''}`;
};

const snapshot = (b: FastBoard) => [
  [...b.cells], b.turn, b.flags, b.halfMoves, b.lo, b.hi, b.score, [...b.material], [...b.royals],
];

function expectSame(board: FastBoard, state: GameState) {
  const before = snapshot(board);
  const moves = board.legalMoves();
  expect(snapshot(board)).toEqual(before); // every move was taken back completely
  expect(moves.map((m) => describeAs(board, m)).sort()).toEqual(engineMoves(generateLegalMoves(state)));
  for (const [side, color] of [[0, 'w'], [1, 'b']] as const) {
    expect(board.isInCheck(side)).toBe(isSideInCheck(state.board, color, state.rules));
  }
  return moves;
}

/** Few pieces, many of them royal or special pawns near their goals, so that rare rules come up */
function randomEndgame(rnd: (n: number) => number): GameState {
  const state = createEmptyState({}, {
    turn: rnd(2) ? 'w' : 'b',
    kingSwapUsed: { w: rnd(3) === 0, b: rnd(3) === 0 },
    citadelExchangeUsed: { w: rnd(3) === 0, b: rnd(3) === 0 },
  });
  const squares = allMainSquareIds();
  let id = 0;
  const put = (sq: string, piece: Omit<Piece, 'id'>) => {
    if (!state.board.has(sq)) state.board.set(sq, { ...piece, id: `p${id++}` });
  };
  const anywhere = () => squares[rnd(squares.length)]!;
  const pawnKinds: PawnKind[] = ['PP', 'PD', 'PC', 'PE', 'PG', 'PK', 'PV', 'PZ', 'PT', 'PN', 'PRK'];
  const types: PieceType[] = ['G', 'V', 'R', 'N', 'C', 'E', 'D', 'T', 'Z'];
  for (const color of ['w', 'b'] as Color[]) {
    const gate = color === 'w' ? ['a8', 'a9', 'a10', 'k1', 'k2'] : ['k1', 'k2', 'k3', 'a8', 'a9'];
    const near = () => (rnd(2) ? gate[rnd(gate.length)]! : anywhere());
    put(near(), { color, type: 'K' });
    if (rnd(2)) put(near(), { color, type: 'PR' });
    if (rnd(2)) put(near(), { color, type: 'AK' });
    for (let i = rnd(6); i >= 0; i--) put(anywhere(), { color, type: types[rnd(types.length)]! });
    for (let i = rnd(3); i >= 0; i--) {
      const rank = color === 'w' ? 2 + rnd(8) : 2 + rnd(8);
      const pawnKind = rnd(2) ? 'PP' : pawnKinds[rnd(pawnKinds.length)]!;
      put(`${'abcdefghijk'[rnd(11)]}${rank}`, {
        color, type: 'P', pawnKind, restingAtEnd: false,
        pawnStage: pawnKind === 'PP' ? (rnd(3) as 0 | 1 | 2) : undefined,
      });
    }
    if (rnd(3) === 0) {
      put(`${'abcdefghijk'[rnd(11)]}${color === 'w' ? 10 : 1}`, {
        color, type: 'P', pawnKind: 'PP', pawnStage: 0, restingAtEnd: true,
      });
    }
  }
  return state;
}

describe('FastBoard agrees with the engine', () => {
  it('through whole random games', () => {
    for (let seed = 1; seed <= 2; seed++) {
      const rnd = randomFrom(seed);
      const game = new TamerlaneGame();
      const board = fast(game.getState());
      const hashes = new Map<string, string>();
      for (let ply = 0; ply < 120 && game.getState().status === 'active'; ply++) {
        const state = game.getState();
        const moves = expectSame(board, state);
        const key = boardPositionKey(state);
        const hash = `${board.lo} ${board.hi}`;
        expect(hashes.get(key) ?? hash).toBe(hash);
        hashes.set(key, hash);
        expect(snapshot(board)).toEqual(snapshot(fast(state)));

        const move = moves[rnd(moves.length)]!;
        game.makeMove(describeMove(board, move) as Move);
        board.make(move);
      }
      expect(new Set(hashes.values()).size).toBe(hashes.size);
    }
  }, 60_000);

  it('in endgames full of royal pieces, citadels and special pawns', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 250; seed++) {
      const rnd = randomFrom(seed * 97);
      const state = randomEndgame(rnd);
      if (isSideInCheck(state.board, state.turn === 'w' ? 'b' : 'w', state.rules)) continue;
      const game = new TamerlaneGame(state);
      for (let ply = 0; ply < 5 && game.getState().status === 'active'; ply++) {
        const board = fast(game.getState());
        const moves = expectSame(board, game.getState());
        if (moves.length === 0) break;
        const legal = generateLegalMoves(game.getState());
        for (const m of legal) seen.add(m.kind);
        // Prefer the rare moves, so that what follows them is compared as well
        const rare = moves.filter((m) => m >> 18 >= 2);
        const pick = rare.length && rnd(2) ? rare : moves;
        const move = pick[rnd(pick.length)]!;
        game.makeMove(describeMove(board, move) as Move);
        board.make(move);
        expect(snapshot(board)).toEqual(snapshot(fast(game.getState())));
      }
    }
    expect([...seen].sort()).toEqual([
      'capture', 'citadel_enter', 'citadel_exchange', 'king_swap', 'normal', 'pawn_of_pawns_jump',
      'pawn_of_pawns_rest', 'pawn_of_pawns_teleport', 'promotion',
    ]);
  }, 60_000);
});
