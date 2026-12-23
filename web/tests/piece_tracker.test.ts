import { describe, expect, it } from 'vitest';
import { TamerlaneGame, type Piece, type SquareId } from '@temur/engine';
import { trackPieces, type TrackedPiece } from '../src/components/pieceTracker';

function tracker() {
  let key = 0;
  let shown: TrackedPiece[] = [];
  return (board: Map<SquareId, Piece>) => {
    shown = trackPieces(shown, board, () => ++key);
    return shown;
  };
}
const at = (list: TrackedPiece[], sq: string) => list.find((t) => t.sq === sq);

describe('trackPieces', () => {
  it('follows only the moved piece, even when the position is rebuilt from FEN', () => {
    const track = tracker();
    const game = new TamerlaneGame();
    const before = track(game.getState().board);
    game.makeMove({ from: 'b2', to: 'c4' });
    const after = track(TamerlaneGame.fromFEN(game.toFEN()).getState().board);

    expect(at(after, 'c4')).toMatchObject({ key: at(before, 'b2')!.key, moves: 1, justMoved: true });
    expect(after.filter((t) => t.justMoved)).toHaveLength(1);
    expect(after.map((t) => t.key).sort()).toEqual(before.map((t) => t.key).sort());
  });

  it('drops a captured piece and keeps a promoted pawn as the same piece', () => {
    const track = tracker();
    const pawn: Piece = { id: 'p', color: 'w', type: 'P', pawnKind: 'PRK' };
    const enemy: Piece = { id: 'e', color: 'b', type: 'V' };
    const before = track(new Map([['a9', pawn], ['b10', enemy]]));
    const after = track(new Map([['b10', { id: 'p', color: 'w', type: 'R' } as Piece]]));

    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ key: at(before, 'a9')!.key, sq: 'b10', moves: 1 });
  });

  it('moves both pieces when the king swaps places', () => {
    const track = tracker();
    const king: Piece = { id: 'k', color: 'w', type: 'K' };
    const rook: Piece = { id: 'r', color: 'w', type: 'R' };
    const before = track(new Map([['f2', king], ['a2', rook]]));
    const after = track(new Map([['f2', rook], ['a2', king]]));

    expect(at(after, 'a2')!.key).toBe(at(before, 'f2')!.key);
    expect(at(after, 'f2')!.key).toBe(at(before, 'a2')!.key);
  });
});
