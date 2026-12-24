import {
  BLACK_CITADEL_ID,
  WHITE_CITADEL_ID,
  applyMove,
  getHighestRoyal,
  isCitadelId,
  isSquareAttackedBy,
  oppositeColor,
  squareIdToCoord,
  PAWN_PROMOTION_MAP,
  type Color,
  type GameState,
  type Move,
  type MoveRecord,
  type Piece,
  type PieceType,
} from '@temur/engine';
import type { Mistake } from './ai/review';
import { uz } from './i18n';

/* What the game says to a player who does not know the rules yet */

const t = uz.coach;
const ROYALS: PieceType[] = ['K', 'PR', 'AK'];

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

const sideName = (color: Color) => (color === 'w' ? uz.game.white : uz.game.black);
const enemyCitadel = (color: Color) => (color === 'w' ? BLACK_CITADEL_ID : WHITE_CITADEL_ID);

export const pieceName = ({ type, pawnKind }: Pick<Piece, 'type' | 'pawnKind'>): string =>
  type === 'P' && pawnKind ? uz.pawns[pawnKind] : uz.pieces[type].name;

/** How the selected piece moves, in one line */
export function describePiece(piece: Piece, moves: Move[]): string {
  let how = uz.pieces[piece.type].short;
  if (piece.restingAtEnd) how = t.restingPawn;
  else if (piece.pawnKind === 'PP') how += ` ${t.pawnOfPawnsGoal}`;
  else if (piece.pawnKind) {
    how += ` ${fill(t.pawnGoal, { piece: uz.pieces[PAWN_PROMOTION_MAP[piece.pawnKind]].name })}`;
  }
  const extra =
    moves.length === 0 ? ` ${t.cannotMove}` : moves.some((m) => m.kind === 'king_swap') ? ` ${t.swapMarked}` : '';
  return `${pieceName(piece)}: ${how}${extra}`;
}

/** Whether the opponent's King can step into this side's citadel and make a draw */
function isCitadelThreatened({ board, turn }: GameState): boolean {
  const own = enemyCitadel(oppositeColor(turn));
  const royal = getHighestRoyal(board, oppositeColor(turn));
  if (!royal || board.has(own)) return false;
  const [a, b] = [squareIdToCoord(royal[0]), squareIdToCoord(own)];
  return Math.max(Math.abs(a.file - b.file), Math.abs(a.rank - b.rank)) === 1;
}

/** Explains a move that ordinary chess does not have */
function explainMove(state: GameState, { move, color }: MoveRecord): string | null {
  const side = sideName(color);
  switch (move.kind) {
    case 'king_swap':
      return fill(t.swapped, { side });
    case 'citadel_exchange':
      return fill(t.exchanged, { side });
    case 'citadel_enter':
      return fill(t.blocked, { side });
    case 'pawn_of_pawns_rest':
      return fill(t.rested, { side });
    case 'pawn_of_pawns_jump':
      return fill(t.jumped, { side });
    case 'pawn_of_pawns_teleport':
      return fill(t.teleported, { side });
    default:
  }
  if (move.captured && ROYALS.includes(move.captured.type)) {
    return fill(t.royalTaken, { piece: pieceName(move.captured), side: sideName(oppositeColor(color)) });
  }
  if (move.kind === 'promotion') {
    const type = move.promotionTo ?? state.board.get(move.to)?.type;
    if (!type) return null;
    return fill(ROYALS.includes(type) ? t.newRoyal : t.promoted, { side, piece: uz.pieces[type].name });
  }
  return null;
}

/** Explains an unusual situation at the moment it comes up; null when there is nothing unusual */
export function explainSituation(state: GameState, legalMoves: Move[], canMove: boolean): string | null {
  if (state.status !== 'active') return null;
  if (canMove) {
    const has = (kind: Move['kind']) => legalMoves.some((m) => m.kind === kind);
    if (state.inCheck === state.turn) return has('king_swap') ? `${t.check} ${t.checkSwap}` : t.check;
    if (has('king_swap')) return t.swapOnly;
    if (has('citadel_exchange')) return `${t.citadelOpen} ${t.citadelExchange}`;
    if (legalMoves.some((m) => m.kind === 'citadel_enter' && m.to === enemyCitadel(state.turn))) {
      return t.citadelOpen;
    }
    if (isCitadelThreatened(state)) return t.citadelThreat;
    if (has('pawn_of_pawns_jump')) return t.canJump;
  }
  // The player's own move is still worth explaining after a quick answer to it
  for (const record of state.moveHistory.slice(-2).reverse()) {
    const text = explainMove(state, record);
    if (text) return text;
  }
  return null;
}

/** A suggested move in words, with the reason when it is a simple one */
export function describeHint(state: GameState, move: Move): string {
  const piece = state.board.get(move.from);
  if (!piece) return '';
  const next = applyMove(state, move);
  const enemy = oppositeColor(state.turn);

  const action =
    move.kind === 'king_swap'
      ? t.hintSwap
      : move.kind === 'citadel_exchange'
        ? t.hintExchange
        : isCitadelId(move.to)
          ? t.hintCitadel
          : t.hintMove;

  let reason = '';
  if (next.winner === state.turn) reason = t.whyWin;
  else if (next.status === 'draw_citadel') reason = t.whyCitadel;
  else if (state.inCheck === state.turn) reason = t.whyCheck;
  else if (move.promotionTo) reason = t.whyPromotion;
  else if (move.captured) reason = t.whyCapture;
  else if (next.inCheck) reason = t.whyGivesCheck;
  else if (
    move.kind === 'normal' &&
    isSquareAttackedBy(state.board, move.from, enemy) &&
    !isSquareAttackedBy(next.board, move.to, enemy)
  ) {
    reason = t.whyEscape;
  }

  return fill(`${action} ${reason}`.trim(), {
    piece: pieceName(piece),
    to: move.to,
    taken: move.captured ? pieceName(move.captured) : '',
    becomes: move.promotionTo ? uz.pieces[move.promotionTo].name : '',
  });
}

/** What the biggest mistake of a game was, what it allowed and what was better */
export function describeMistake(
  state: GameState,
  positions: GameState[],
  { ply, better, punishment }: Mistake,
  nameSide: boolean,
): string {
  const { move, moveNumber, color } = state.moveHistory[ply]!;
  const piece = positions[ply]!.board.get(move.from)!;
  const after = positions[ply + 1]!;
  let result = '';
  if (punishment && applyMove(after, punishment).winner) result = t.mistakeLost;
  else if (punishment?.captured) result = fill(t.mistakeCost, { taken: pieceName(punishment.captured) });
  else if (punishment && !isCitadelId(punishment.to)) {
    result = fill(t.mistakeAnswer, {
      piece: pieceName(after.board.get(punishment.from)!),
      to: punishment.to,
    });
  }
  return [
    nameSide ? `${sideName(color)}.` : '',
    fill(isCitadelId(move.to) ? t.mistakeCitadel : t.mistake, {
      number: String(moveNumber),
      piece: pieceName(piece),
      to: move.to,
    }),
    result,
    fill(t.mistakeBetter, { hint: describeHint(positions[ply]!, better) }),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Why the game is over, for someone who has never seen this ending */
export function explainEnd(state: GameState): string | null {
  const reasons: Partial<Record<string, string>> = uz.game.endings;
  const text = reasons[state.status];
  if (!text) return null;
  const last = state.moveHistory[state.moveHistory.length - 1]?.color ?? state.turn;
  return fill(text, {
    loser: sideName(state.winner ? oppositeColor(state.winner) : state.turn),
    mover: sideName(last),
  });
}
