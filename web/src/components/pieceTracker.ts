import type { Piece, SquareId } from '@temur/engine';

export interface TrackedPiece {
  /** Stable React key: the same physical piece keeps it across moves */
  key: number;
  sq: SquareId;
  piece: Piece;
  /** How many times this piece has moved while on screen; replays the hop animation */
  moves: number;
  /** Moved in the latest position, so it is drawn above the others */
  justMoved: boolean;
}

const sameKind = (a: Piece, b: Piece) =>
  a.color === b.color && a.type === b.type && a.pawnKind === b.pawnKind;

const isPromotionOf = (pawn: Piece, promoted: Piece) =>
  pawn.color === promoted.color && pawn.type === 'P' && promoted.type !== 'P';

/**
 * Matches the pieces of a new position to those already on screen, so each can slide to its
 * new square. Engine piece ids are not used: positions synced from the server are rebuilt
 * from FEN, which numbers the pieces again every time.
 */
export function trackPieces(
  prev: TrackedPiece[],
  board: Map<SquareId, Piece>,
  newKey: () => number,
): TrackedPiece[] {
  const left = new Map(prev.map((t) => [t.sq, t]));
  const next: TrackedPiece[] = [];
  let pending = [...board.entries()];

  pending = pending.filter(([sq, piece]) => {
    const same = left.get(sq);
    if (!same || !sameKind(same.piece, piece)) return true;
    left.delete(sq);
    next.push({ ...same, piece, justMoved: false });
    return false;
  });

  for (const matches of [sameKind, isPromotionOf]) {
    pending = pending.filter(([sq, piece]) => {
      const from = [...left.values()].find((t) => matches(t.piece, piece));
      if (!from) return true;
      left.delete(from.sq);
      next.push({ key: from.key, sq, piece, moves: from.moves + 1, justMoved: true });
      return false;
    });
  }

  for (const [sq, piece] of pending) {
    next.push({ key: newKey(), sq, piece, moves: 0, justMoved: false });
  }

  // Keep DOM order fixed: re-ordering nodes would interrupt running animations
  return next.sort((a, b) => a.key - b.key);
}
