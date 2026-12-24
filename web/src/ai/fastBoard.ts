import {
  BLACK_CITADEL_ID,
  WHITE_CITADEL_ID,
  coordToSquareId,
  squareIdToCoord,
  type GameState,
  type MoveKind,
  type Piece,
  type SquareId,
} from '@temur/engine';

/**
 * A second, much faster implementation of the default rules, for the bot's search only.
 * @temur/engine stays the authority: tests compare the two move by move, and the bot's choice is
 * played through the engine.
 *
 * The board is one array with a border three squares wide, so no leap can leave it unnoticed.
 */
const WIDTH = 17;
const BORDER = 3;
export const WHITE_CITADEL = 272;
export const BLACK_CITADEL = 273;
export const CELLS = 274;
const OFF = 255;

const cellAt = (file: number, rank: number) => (rank + BORDER) * WIDTH + file + BORDER;
const MAIN = Int16Array.from({ length: 110 }, (_, i) => cellAt(i % 11, Math.floor(i / 11)));

/** File and rank of every cell, 0-based; citadels stand beside the board */
export const FILE = new Int8Array(CELLS).fill(-9);
export const RANK = new Int8Array(CELLS).fill(-9);
for (const c of MAIN) {
  FILE[c] = (c % WIDTH) - BORDER;
  RANK[c] = Math.floor(c / WIDTH) - BORDER;
}
FILE[WHITE_CITADEL] = 11;
RANK[WHITE_CITADEL] = 1;
FILE[BLACK_CITADEL] = -1;
RANK[BLACK_CITADEL] = 8;

const NEXT_TO_WHITE_CITADEL = [cellAt(10, 0), cellAt(10, 1), cellAt(10, 2)];
const NEXT_TO_BLACK_CITADEL = [cellAt(0, 7), cellAt(0, 8), cellAt(0, 9)];

/** Piece kinds; black pieces add 32. Each pawn kind and each stage of the Pawn of Pawns is its own kind */
export const T = {
  K: 1, PR: 2, AK: 3, G: 4, V: 5, R: 6, N: 7, C: 8, E: 9, D: 10, T: 11, Z: 12,
  PD: 13, PC: 14, PE: 15, PG: 16, PK: 17, PV: 18, PZ: 19, PT: 20, PN: 21, PRK: 22,
  PP0: 23, PP1: 24, PP2: 25, PP_REST: 26,
} as const;
export const KINDS = 27;
/** What each pawn becomes on the last rank; 0 for the Pawn of Pawns on its first two journeys */
export const PROMOTES_TO = new Uint8Array(KINDS);
for (const [pawn, piece] of [
  [T.PD, T.D], [T.PC, T.C], [T.PE, T.E], [T.PG, T.G], [T.PK, T.PR], [T.PV, T.V],
  [T.PZ, T.Z], [T.PT, T.T], [T.PN, T.N], [T.PRK, T.R], [T.PP2, T.AK],
] as const) {
  PROMOTES_TO[pawn] = piece;
}
const isPawn = (kind: number) => kind >= T.PD && kind <= T.PP2;

const ORTHO = [1, -1, WIDTH, -WIDTH];
const DIAG = [WIDTH + 1, WIDTH - 1, -WIDTH + 1, -WIDTH - 1];
const KNIGHT = [2 + WIDTH, 2 - WIDTH, -2 + WIDTH, -2 - WIDTH, 1 + 2 * WIDTH, 1 - 2 * WIDTH, -1 + 2 * WIDTH, -1 - 2 * WIDTH];
const CAMEL = [3 + WIDTH, 3 - WIDTH, -3 + WIDTH, -3 - WIDTH, 1 + 3 * WIDTH, 1 - 3 * WIDTH, -1 + 3 * WIDTH, -1 - 3 * WIDTH];
const ELEPHANT = DIAG.map((d) => 2 * d);
const DABBABA = ORTHO.map((d) => 2 * d);
/** Pieces that make one step or leap of a fixed shape */
const STEPS: number[][] = [];
STEPS[T.K] = STEPS[T.PR] = STEPS[T.AK] = [...ORTHO, ...DIAG];
STEPS[T.G] = DIAG;
STEPS[T.V] = ORTHO;
STEPS[T.N] = KNIGHT;
STEPS[T.C] = CAMEL;
STEPS[T.E] = ELEPHANT;
STEPS[T.D] = DABBABA;

/** A move is one number: from | to << 9 | kind << 18. For a teleport, `to` is the last-rank square */
export const M = { PLAIN: 0, PROMOTE: 1, REST: 2, JUMP: 3, TELEPORT: 4, CITADEL: 5, EXCHANGE: 6, SWAP: 7 } as const;
export const encode = (from: number, to: number, kind: number) => from | (to << 9) | (kind << 18);
export const fromOf = (move: number) => move & 511;
export const toOf = (move: number) => (move >> 9) & 511;
export const kindOf = (move: number) => move >> 18;

const KING_PAWN_START = [cellAt(5, 2), cellAt(5, 7)];

// Position hashes: two 32-bit numbers, from a fixed-seed generator so that runs are repeatable
let seed = 0x2545f491;
const random32 = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const HASH_LO = Int32Array.from({ length: 64 * CELLS }, random32);
const HASH_HI = Int32Array.from({ length: 64 * CELLS }, random32);
const TURN_LO = random32();
const TURN_HI = random32();
/** For swap used by white, by black, exchange used by white, by black */
const FLAG_LO = Int32Array.from({ length: 4 }, random32);
const FLAG_HI = Int32Array.from({ length: 4 }, random32);

const MAX_PLY = 256;
const UNDO_SLOTS = 14;

export class FastBoard {
  readonly cells = new Uint8Array(CELLS).fill(OFF);
  /** 0 white, 1 black */
  turn = 0;
  /** Bits 0-1: king swap used by white, black. Bits 2-3: citadel exchange used */
  flags = 0;
  halfMoves = 0;
  lo = 0;
  hi = 0;
  /** Sum of `values` for white minus black, kept up to date by every move */
  score = 0;
  /** Value of all non-royal pieces of each side */
  readonly material = new Int32Array(2);
  /** Cells of King, Prince and Adventitious King of white, then of black; -1 if absent */
  readonly royals = new Int16Array(6).fill(-1);

  private readonly undoState = new Int32Array(MAX_PLY * UNDO_SLOTS);
  private readonly changedCell = new Int16Array(MAX_PLY * 4);
  private readonly changedFrom = new Uint8Array(MAX_PLY * 4);
  private changes = 0;
  private ply = 0;
  private readonly reachBuffer = new Int16Array(128);

  /** `values[code * CELLS + cell]`: worth of a piece there; `pieceValues[kind]`: without the place */
  constructor(
    state: GameState,
    private readonly values: Int16Array,
    private readonly pieceValues: Int16Array,
  ) {
    for (const c of MAIN) this.cells[c] = 0;
    this.cells[WHITE_CITADEL] = 0;
    this.cells[BLACK_CITADEL] = 0;
    for (const [sq, piece] of state.board) this.add(cellOf(sq), codeOf(piece));
    if (state.turn === 'b') this.flipTurn();
    this.setFlags(
      (state.kingSwapUsed.w ? 1 : 0) |
        (state.kingSwapUsed.b ? 2 : 0) |
        (state.citadelExchangeUsed.w ? 4 : 0) |
        (state.citadelExchangeUsed.b ? 8 : 0),
    );
    this.halfMoves = state.halfMoveClock;
  }

  private add(cell: number, code: number): void {
    const side = code >> 5;
    const kind = code & 31;
    const i = code * CELLS + cell;
    this.cells[cell] = code;
    this.lo ^= HASH_LO[i]!;
    this.hi ^= HASH_HI[i]!;
    this.score += side === 0 ? this.values[i]! : -this.values[i]!;
    if (kind <= T.AK) this.royals[side * 3 + kind - 1] = cell;
    else this.material[side]! += this.pieceValues[kind]!;
  }

  private remove(cell: number): void {
    const code = this.cells[cell]!;
    const side = code >> 5;
    const kind = code & 31;
    const i = code * CELLS + cell;
    this.cells[cell] = 0;
    this.lo ^= HASH_LO[i]!;
    this.hi ^= HASH_HI[i]!;
    this.score -= side === 0 ? this.values[i]! : -this.values[i]!;
    if (kind <= T.AK) this.royals[side * 3 + kind - 1] = -1;
    else this.material[side]! -= this.pieceValues[kind]!;
  }

  /** Puts a piece (or 0 for none) on a cell, remembering what was there */
  private change(cell: number, code: number): void {
    const old = this.cells[cell]!;
    const slot = this.ply * 4 + this.changes++;
    this.changedCell[slot] = cell;
    this.changedFrom[slot] = old;
    if (old) this.remove(cell);
    if (code) this.add(cell, code);
  }

  private flipTurn(): void {
    this.turn ^= 1;
    this.lo ^= TURN_LO;
    this.hi ^= TURN_HI;
  }

  private setFlags(flags: number): void {
    const changed = flags ^ this.flags;
    for (let i = 0; i < 4; i++) {
      if (changed & (1 << i)) {
        this.lo ^= FLAG_LO[i]!;
        this.hi ^= FLAG_HI[i]!;
      }
    }
    this.flags = flags;
  }

  private save(): void {
    const u = this.undoState;
    const base = this.ply * UNDO_SLOTS;
    u[base] = this.lo;
    u[base + 1] = this.hi;
    u[base + 2] = this.score;
    u[base + 3] = this.halfMoves;
    u[base + 4] = this.flags;
    u[base + 5] = this.material[0]!;
    u[base + 6] = this.material[1]!;
    for (let i = 0; i < 6; i++) u[base + 7 + i] = this.royals[i]!;
    this.changes = 0;
  }

  /** Plays a move without checking it; the caller tests `isInCheck` and undoes an illegal one */
  make(move: number): void {
    this.save();
    const cells = this.cells;
    const side = this.turn;
    const from = fromOf(move);
    const to = toOf(move);
    const piece = cells[from]!;
    const kind = piece & 31;
    const target = cells[to]!;
    this.halfMoves = isPawn(kind) || kind === T.PP_REST || target ? 0 : this.halfMoves + 1;

    switch (kindOf(move)) {
      case M.PLAIN:
      case M.CITADEL:
        this.change(from, 0);
        this.change(to, piece);
        break;
      case M.PROMOTE:
        this.change(from, 0);
        this.change(to, (side << 5) | PROMOTES_TO[kind]!);
        break;
      case M.REST:
        this.change(from, 0);
        this.change(to, (side << 5) | T.PP_REST);
        break;
      case M.JUMP:
        this.change(from, 0);
        this.change(to, (side << 5) | T.PP1);
        break;
      case M.TELEPORT: {
        this.change(from, 0);
        this.change(to, 0);
        const start = KING_PAWN_START[side]!;
        const occupant = cells[start]! & 31;
        // A King, Prince or Adventitious King there keeps the pawn on the last rank
        this.change(occupant >= T.K && occupant <= T.AK ? to : start, (side << 5) | T.PP2);
        break;
      }
      case M.EXCHANGE:
        this.halfMoves = this.undoState[this.ply * UNDO_SLOTS + 3]! + 1;
        this.change(from, 0);
        this.change(to, 0);
        this.change(side === 0 ? BLACK_CITADEL : WHITE_CITADEL, target);
        this.change(to, piece);
        this.setFlags(this.flags | (4 << side));
        break;
      case M.SWAP:
        this.halfMoves = this.undoState[this.ply * UNDO_SLOTS + 3]! + 1;
        this.change(from, target);
        this.change(to, piece);
        this.setFlags(this.flags | (1 << side));
        break;
    }
    this.undoState[this.ply * UNDO_SLOTS + 13] = this.changes;
    this.flipTurn();
    this.ply++;
  }

  /** Passes the turn; undone like any move */
  makeNull(): void {
    this.save();
    this.undoState[this.ply * UNDO_SLOTS + 13] = 0;
    this.halfMoves++;
    this.flipTurn();
    this.ply++;
  }

  undo(): void {
    this.ply--;
    this.turn ^= 1;
    const u = this.undoState;
    const base = this.ply * UNDO_SLOTS;
    for (let i = u[base + 13]! - 1; i >= 0; i--) {
      const slot = this.ply * 4 + i;
      this.cells[this.changedCell[slot]!] = this.changedFrom[slot]!;
    }
    this.lo = u[base]!;
    this.hi = u[base + 1]!;
    this.score = u[base + 2]!;
    this.halfMoves = u[base + 3]!;
    this.flags = u[base + 4]!;
    this.material[0] = u[base + 5]!;
    this.material[1] = u[base + 6]!;
    for (let i = 0; i < 6; i++) this.royals[i] = u[base + 7 + i]!;
  }

  /** Looks outwards from the cell for every kind of attacker */
  isAttacked(cell: number, bySide: number): boolean {
    if (cell >= WHITE_CITADEL) return false;
    const cells = this.cells;
    const own = bySide << 5;

    const behind = bySide === 0 ? -WIDTH : WIDTH;
    for (let side = -1; side <= 1; side += 2) {
      const p = cells[cell + behind + side]!;
      if (p !== OFF && p >> 5 === bySide && isPawn(p & 31)) return true;
    }
    for (let i = 0; i < 8; i++) {
      if (cells[cell + KNIGHT[i]!] === own + T.N || cells[cell + CAMEL[i]!] === own + T.C) return true;
    }
    for (let i = 0; i < 4; i++) {
      if (cells[cell + ELEPHANT[i]!] === own + T.E || cells[cell + DABBABA[i]!] === own + T.D) return true;

      // Straight lines: King and Vizier next to the cell, Rook, and the Giraffe's long arm
      const o = ORTHO[i]!;
      const across = i < 2 ? WIDTH : 1;
      let p = cell + o;
      let distance = 1;
      while (cells[p] === 0) {
        if (
          distance >= 3 &&
          (cells[p + o + across] === own + T.Z || cells[p + o - across] === own + T.Z)
        ) {
          return true;
        }
        p += o;
        distance++;
      }
      let q = cells[p]!;
      if (q === own + T.R) return true;
      if (distance === 1 && q !== OFF && q >> 5 === bySide && ((q & 31) <= T.AK || (q & 31) === T.V)) return true;

      // Diagonals: King and General next to the cell, Picket from two squares on
      const d = DIAG[i]!;
      p = cell + d;
      distance = 1;
      while (cells[p] === 0) {
        p += d;
        distance++;
      }
      q = cells[p]!;
      if (distance > 1) {
        if (q === own + T.T) return true;
      } else if (q !== OFF && q >> 5 === bySide && ((q & 31) <= T.AK || (q & 31) === T.G)) {
        return true;
      }
    }
    return false;
  }

  /** Only a side's last King, Prince or Adventitious King can be in check */
  isInCheck(side: number): boolean {
    let last = -1;
    for (let i = side * 3; i < side * 3 + 3; i++) {
      const cell = this.royals[i]!;
      if (cell < 0) continue;
      if (last >= 0) return false;
      last = cell;
    }
    return last >= 0 && this.isAttacked(last, side ^ 1);
  }

  /** Writes the cells a piece can move to and returns how many there are */
  private reach(from: number, code: number, out: Int16Array, capturesOnly: boolean): number {
    const cells = this.cells;
    const side = code >> 5;
    const kind = code & 31;
    let n = 0;

    /** Adds the cell if the piece may stop there; true if it may also travel on */
    const visit = (cell: number): boolean => {
      const p = cells[cell]!;
      if (p === 0) {
        if (!capturesOnly) out[n++] = cell;
        return true;
      }
      if (p !== OFF && p >> 5 !== side && (p & 31) !== T.PP_REST) out[n++] = cell;
      return false;
    };

    if (from >= WHITE_CITADEL) {
      for (const cell of from === WHITE_CITADEL ? NEXT_TO_WHITE_CITADEL : NEXT_TO_BLACK_CITADEL) visit(cell);
      return n;
    }

    const steps = STEPS[kind];
    if (steps) {
      for (let i = 0; i < steps.length; i++) visit(from + steps[i]!);
    } else if (isPawn(kind)) {
      const forward = side === 0 ? WIDTH : -WIDTH;
      const isLastRank = RANK[from + forward] === (side === 0 ? 9 : 0);
      if ((!capturesOnly || isLastRank) && cells[from + forward] === 0) out[n++] = from + forward;
      if (cells[from + forward - 1]) visit(from + forward - 1);
      if (cells[from + forward + 1]) visit(from + forward + 1);
    } else if (kind === T.R) {
      for (let i = 0; i < 4; i++) {
        let cell = from + ORTHO[i]!;
        while (visit(cell)) cell += ORTHO[i]!;
      }
    } else if (kind === T.T) {
      for (let i = 0; i < 4; i++) {
        const d = DIAG[i]!;
        if (cells[from + d] !== 0) continue;
        let cell = from + 2 * d;
        while (visit(cell)) cell += d;
      }
    } else if (kind === T.Z) {
      for (let i = 0; i < 4; i++) {
        const d = DIAG[i]!;
        const corner = from + d;
        if (cells[corner] !== 0) continue;
        const up = d > 0 ? WIDTH : -WIDTH;
        for (let axis = 0; axis < 2; axis++) {
          const o = axis === 0 ? up : d - up;
          if (cells[corner + o] !== 0 || cells[corner + 2 * o] !== 0) continue;
          let cell = corner + 3 * o;
          while (visit(cell)) cell += o;
        }
      }
    }
    return n;
  }

  /** Whether the resting Pawn of Pawns would fork two pieces, or trap one, from the cell */
  private canJumpTo(from: number, cell: number): boolean {
    const cells = this.cells;
    const side = this.turn;
    const occupant = cells[cell]!;
    const kind = occupant & 31;
    if (cell === from || (occupant && (kind <= T.AK || kind === T.PP_REST))) return false;

    const forward = side === 0 ? WIDTH : -WIDTH;
    let victims = 0;
    let victim = 0;
    for (let d = -1; d <= 1; d += 2) {
      const p = cells[cell + forward + d]!;
      if (p && p !== OFF && p >> 5 !== side && (p & 31) !== T.PP_REST) {
        victims++;
        victim = cell + forward + d;
      }
    }
    if (victims !== 1) return victims === 2;
    if ((cells[victim]! & 31) <= T.AK) return false;

    const resting = cells[from]!;
    cells[from] = 0;
    cells[cell] = (side << 5) | T.PP1;
    let trapped = true;
    const n = this.reach(victim, cells[victim]!, this.reachBuffer, false);
    for (let i = 0; i < n && trapped; i++) {
      const escape = this.reachBuffer[i]!;
      if (escape === cell || !this.isAttacked(escape, side)) trapped = false;
    }
    cells[from] = resting;
    cells[cell] = occupant;
    return trapped;
  }

  private readonly targets = new Int16Array(128);

  /**
   * Writes the side's moves from `start` on and returns the index after the last. They may leave
   * the King in check; king swaps are not included. With `forcingOnly`: captures and promotions.
   */
  generate(out: Int32Array, start: number, forcingOnly = false): number {
    const cells = this.cells;
    const side = this.turn;
    const lastRank = side === 0 ? 9 : 0;
    let n = start;

    for (let i = 0; i < 112; i++) {
      const from = i < 110 ? MAIN[i]! : WHITE_CITADEL + i - 110;
      const piece = cells[from]!;
      if (!piece || piece >> 5 !== side) continue;
      const kind = piece & 31;

      if (kind === T.PP_REST) {
        for (let j = 0; j < 110; j++) {
          const to = MAIN[j]!;
          if (forcingOnly && (!cells[to] || cells[to]! >> 5 === side)) continue;
          if (this.canJumpTo(from, to)) out[n++] = encode(from, to, M.JUMP);
        }
        continue;
      }

      const count = this.reach(from, piece, this.targets, forcingOnly);
      const promotes = isPawn(kind);
      const special = !promotes ? 0 : PROMOTES_TO[kind] ? M.PROMOTE : kind === T.PP0 ? M.REST : M.TELEPORT;
      for (let j = 0; j < count; j++) {
        const to = this.targets[j]!;
        out[n++] = encode(from, to, promotes && RANK[to] === lastRank ? special : M.PLAIN);
      }
    }
    return forcingOnly ? n : this.generateCitadelMoves(out, n);
  }

  private generateCitadelMoves(out: Int32Array, start: number): number {
    let n = start;
    const side = this.turn;
    const base = side * 3;
    const enemyCitadel = side === 0 ? BLACK_CITADEL : WHITE_CITADEL;
    const nextToEnemy = side === 0 ? NEXT_TO_BLACK_CITADEL : NEXT_TO_WHITE_CITADEL;
    const highest = this.royals[base]! >= 0 ? 0 : this.royals[base + 1]! >= 0 ? 1 : 2;
    const from = this.royals[base + highest]!;
    if (!this.cells[enemyCitadel] && nextToEnemy.includes(from)) {
      out[n++] = encode(from, enemyCitadel, M.CITADEL);
      if (highest === 0 && !(this.flags & (4 << side))) {
        for (let i = 1; i < 3; i++) {
          const other = this.royals[base + i]!;
          if (other >= 0 && other < WHITE_CITADEL) out[n++] = encode(from, other, M.EXCHANGE);
        }
      }
    }

    const ownCitadel = side === 0 ? WHITE_CITADEL : BLACK_CITADEL;
    const nextToOwn = side === 0 ? NEXT_TO_WHITE_CITADEL : NEXT_TO_BLACK_CITADEL;
    const adventitious = this.royals[base + 2]!;
    if (!this.cells[ownCitadel] && nextToOwn.includes(adventitious)) {
      out[n++] = encode(adventitious, ownCitadel, M.CITADEL);
    }
    return n;
  }

  /** The King's once-per-game swap; only for a side in check or without any other legal move */
  generateSwaps(out: Int32Array, start: number): number {
    const side = this.turn;
    const king = this.royals[side * 3]!;
    let n = start;
    if (this.flags & (1 << side) || king < 0 || king >= WHITE_CITADEL) return n;
    for (const cell of MAIN) {
      const p = this.cells[cell]!;
      if (p && p >> 5 === side && (p & 31) > T.AK && (p & 31) !== T.PP_REST) {
        out[n++] = encode(king, cell, M.SWAP);
      }
    }
    return n;
  }

  /** Every legal move, as the engine lists them. Too slow for the search itself */
  legalMoves(): number[] {
    const side = this.turn;
    const buffer = new Int32Array(1024);
    const filter = (end: number) =>
      [...buffer.subarray(0, end)].filter((move) => {
        this.make(move);
        const legal = !this.isInCheck(side);
        this.undo();
        return legal;
      });
    const legal = filter(this.generate(buffer, 0));
    if (legal.length === 0 || this.isInCheck(side)) legal.push(...filter(this.generateSwaps(buffer, 0)));
    return legal;
  }
}

function cellOf(sq: SquareId): number {
  if (sq === WHITE_CITADEL_ID) return WHITE_CITADEL;
  if (sq === BLACK_CITADEL_ID) return BLACK_CITADEL;
  const { file, rank } = squareIdToCoord(sq);
  return cellAt(file, rank);
}

function codeOf(piece: Piece): number {
  const side = piece.color === 'w' ? 0 : 32;
  if (piece.type !== 'P') return side + T[piece.type];
  const kind = piece.pawnKind ?? 'PP';
  if (kind !== 'PP') return side + T[kind];
  if (piece.restingAtEnd) return side + T.PP_REST;
  return side + T.PP0 + (piece.pawnStage ?? 0);
}

/** The engine's way of naming a move, enough to find it among its legal moves */
export function describeMove(
  board: FastBoard,
  move: number,
): { from: SquareId; to: SquareId; via?: SquareId; kind?: MoveKind } {
  const name = (cell: number) => coordToSquareId({ file: FILE[cell]!, rank: RANK[cell]! });
  const from = name(fromOf(move));
  const to = name(toOf(move));
  switch (kindOf(move)) {
    case M.TELEPORT:
      return { from, to: name(KING_PAWN_START[board.turn]!), via: to, kind: 'pawn_of_pawns_teleport' };
    case M.EXCHANGE:
      return { from, to, kind: 'citadel_exchange' };
    case M.SWAP:
      return { from, to, kind: 'king_swap' };
    default:
      return { from, to };
  }
}
