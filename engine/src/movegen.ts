import {
  BLACK_CITADEL_COORD,
  BLACK_CITADEL_ID,
  BOARD_FILES,
  BOARD_RANKS,
  WHITE_CITADEL_COORD,
  WHITE_CITADEL_ID,
  allMainSquareIds,
  coordToSquareId,
  isCitadelId,
  isMainCoord,
  oppositeColor,
  squareIdToCoord,
} from './coords.js';
import { boardPositionKey, toFEN } from './fen.js';
import { PAWN_PROMOTION_MAP, cloneBoard, clonePiece, createSnapshot, isRoyalPiece } from './setup.js';
import type {
  Color,
  Coord,
  GameSnapshot,
  GameState,
  Move,
  MoveRecord,
  Piece,
  PieceType,
  PromotablePieceType,
  RuleSet,
  SquareId,
} from './types.js';

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const ALL_DIRS: ReadonlyArray<readonly [number, number]> = [...ORTHO_DIRS, ...DIAG_DIRS];

const KNIGHT_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
];

const CAMEL_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [3, 1],
  [3, -1],
  [-3, 1],
  [-3, -1],
  [1, 3],
  [1, -3],
  [-1, 3],
  [-1, -3],
];

const ELEPHANT_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [2, 2],
  [2, -2],
  [-2, 2],
  [-2, -2],
];

const DABBABA_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
];

function royalRank(type: PieceType): number {
  if (type === 'K') return 3;
  if (type === 'PR') return 2;
  if (type === 'AK') return 1;
  return 0;
}

export function getRoyals(board: Map<SquareId, Piece>, color: Color): Array<[SquareId, Piece]> {
  const result: Array<[SquareId, Piece]> = [];
  for (const [sq, piece] of board.entries()) {
    if (piece.color === color && isRoyalPiece(piece)) {
      result.push([sq, piece]);
    }
  }
  return result;
}

export function getHighestRoyal(board: Map<SquareId, Piece>, color: Color): [SquareId, Piece] | null {
  const royals = getRoyals(board, color);
  if (royals.length === 0) return null;
  royals.sort((a, b) => royalRank(b[1].type) - royalRank(a[1].type));
  return royals[0]!;
}

export function getCheckedRoyalSquare(
  board: Map<SquareId, Piece>,
  color: Color,
  rules: RuleSet,
): SquareId | null {
  const royals = getRoyals(board, color);
  if (royals.length === 0) return null;

  if (rules.royalCheckmateRule === 'last_royal_only') {
    if (royals.length > 1) return null;
    return royals[0]![0];
  }

  // 'main_king_always'
  const mainKing = royals.find(([, p]) => p.type === 'K');
  if (mainKing) return mainKing[0];
  royals.sort((a, b) => royalRank(b[1].type) - royalRank(a[1].type));
  return royals[0]![0];
}

function canCaptureTarget(target: Piece | undefined, attackerColor: Color): boolean {
  if (!target) return false;
  if (target.color === attackerColor) return false;
  if (target.restingAtEnd) return false;
  return true;
}

/**
 * Generates attack target squares on the main 11x10 board for a single piece.
 * Used both for attack detection and movement generation.
 */
function getPieceReachableMainSquares(
  board: Map<SquareId, Piece>,
  fromCoord: Coord,
  piece: Piece,
  includeEmpty: boolean,
  includeCaptures: boolean,
): SquareId[] {
  const targets: SquareId[] = [];
  const tryPush = (f: number, r: number): boolean => {
    if (!isMainCoord(f, r)) return false;
    const sq = coordToSquareId({ file: f, rank: r });
    const occ = board.get(sq);
    if (!occ) {
      if (includeEmpty) targets.push(sq);
      return true; // unobstructed
    }
    if (includeCaptures && canCaptureTarget(occ, piece.color)) {
      targets.push(sq);
    }
    return false; // blocked
  };

  switch (piece.type) {
    case 'K':
    case 'PR':
    case 'AK': {
      for (const [df, dr] of ALL_DIRS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'G': {
      for (const [df, dr] of DIAG_DIRS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'V': {
      for (const [df, dr] of ORTHO_DIRS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'R': {
      for (const [df, dr] of ORTHO_DIRS) {
        for (let step = 1; step < Math.max(BOARD_FILES, BOARD_RANKS); step++) {
          if (!tryPush(fromCoord.file + df * step, fromCoord.rank + dr * step)) break;
        }
      }
      break;
    }
    case 'N': {
      for (const [df, dr] of KNIGHT_DELTAS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'C': {
      for (const [df, dr] of CAMEL_DELTAS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'E': {
      for (const [df, dr] of ELEPHANT_DELTAS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'D': {
      for (const [df, dr] of DABBABA_DELTAS) {
        tryPush(fromCoord.file + df, fromCoord.rank + dr);
      }
      break;
    }
    case 'T': {
      for (const [df, dr] of DIAG_DIRS) {
        const firstF = fromCoord.file + df;
        const firstR = fromCoord.rank + dr;
        if (!isMainCoord(firstF, firstR)) continue;
        // 1st diagonal square must be empty (cannot stop or capture on step 1)
        if (board.has(coordToSquareId({ file: firstF, rank: firstR }))) continue;

        for (let step = 2; step < Math.max(BOARD_FILES, BOARD_RANKS); step++) {
          if (!tryPush(fromCoord.file + df * step, fromCoord.rank + dr * step)) break;
        }
      }
      break;
    }
    case 'Z': {
      for (const [df, dr] of DIAG_DIRS) {
        const diagF = fromCoord.file + df;
        const diagR = fromCoord.rank + dr;
        if (!isMainCoord(diagF, diagR)) continue;
        // Must pass freely through the initial diagonal square
        if (board.has(coordToSquareId({ file: diagF, rank: diagR }))) continue;

        // Two outward orthogonal axes
        const axes: Array<readonly [number, number]> = [
          [df, 0],
          [0, dr],
        ];
        for (const [axF, axR] of axes) {
          // Steps 1 and 2 along the orthogonal axis must be empty and inside the board
          let pathClear = true;
          for (let step = 1; step <= 2; step++) {
            const pf = diagF + axF * step;
            const pr = diagR + axR * step;
            if (!isMainCoord(pf, pr) || board.has(coordToSquareId({ file: pf, rank: pr }))) {
              pathClear = false;
              break;
            }
          }
          if (!pathClear) continue;

          // Step 3+ can land on empty or capture enemy piece
          for (let step = 3; step < Math.max(BOARD_FILES, BOARD_RANKS); step++) {
            if (!tryPush(diagF + axF * step, diagR + axR * step)) break;
          }
        }
      }
      break;
    }
    case 'P': {
      if (piece.restingAtEnd) break;
      const forward = piece.color === 'w' ? 1 : -1;
      if (includeEmpty) {
        const fwdF = fromCoord.file;
        const fwdR = fromCoord.rank + forward;
        if (isMainCoord(fwdF, fwdR)) {
          const fwdSq = coordToSquareId({ file: fwdF, rank: fwdR });
          if (!board.has(fwdSq)) targets.push(fwdSq);
        }
      }
      if (includeCaptures) {
        for (const df of [-1, 1]) {
          const capF = fromCoord.file + df;
          const capR = fromCoord.rank + forward;
          if (!isMainCoord(capF, capR)) continue;
          const capSq = coordToSquareId({ file: capF, rank: capR });
          const occ = board.get(capSq);
          if (canCaptureTarget(occ, piece.color)) {
            targets.push(capSq);
          }
        }
      }
      break;
    }
  }

  return targets;
}

/** Whether the color could capture an enemy piece on the square, whatever stands there now */
export function isSquareAttackedBy(
  position: Map<SquareId, Piece>,
  targetSq: SquareId,
  attackerColor: Color,
): boolean {
  // Citadels cannot be attacked by enemy pieces
  if (isCitadelId(targetSq)) return false;

  // Reachable squares count as captures only where an enemy stands, so put one there
  let board = position;
  if (!canCaptureTarget(position.get(targetSq), attackerColor)) {
    board = new Map(position);
    board.set(targetSq, { id: 'probe', color: oppositeColor(attackerColor), type: 'V' });
  }

  for (const [sq, piece] of board.entries()) {
    if (piece.color !== attackerColor) continue;
    if (isCitadelId(sq)) continue; // piece inside citadel does not project attacks onto main board
    if (piece.restingAtEnd) continue;

    const fromCoord = squareIdToCoord(sq);
    if (piece.type === 'P') {
      const forward = piece.color === 'w' ? 1 : -1;
      const targetCoord = squareIdToCoord(targetSq);
      if (
        targetCoord.rank === fromCoord.rank + forward &&
        Math.abs(targetCoord.file - fromCoord.file) === 1
      ) {
        return true;
      }
      continue;
    }

    const attacked = getPieceReachableMainSquares(board, fromCoord, piece, false, true);
    if (attacked.includes(targetSq)) return true;
  }

  return false;
}

export function isSideInCheck(board: Map<SquareId, Piece>, color: Color, rules: RuleSet): boolean {
  const checkedSq = getCheckedRoyalSquare(board, color, rules);
  if (!checkedSq) return false;
  return isSquareAttackedBy(board, checkedSq, oppositeColor(color));
}

function getPromotionType(piece: Piece, rules: RuleSet): PromotablePieceType | null {
  if (piece.type !== 'P' || !piece.pawnKind) return null;
  if (piece.pawnKind !== 'PP') {
    return PAWN_PROMOTION_MAP[piece.pawnKind];
  }
  if (rules.pawnOfPawnsVariant === 'direct_adventitious') return 'AK';
  if (rules.pawnOfPawnsVariant === 'promotes_to_vizier') return 'V';
  // historical_3_stage: stage 2 promotes to AK; stage 0 and 1 have special handling
  if ((piece.pawnStage ?? 0) >= 2) return 'AK';
  return null;
}

function buildNotation(
  piece: Piece,
  from: SquareId,
  to: SquareId,
  kind: Move['kind'],
  promotionTo?: PromotablePieceType,
): string {
  if (kind === 'king_swap' || kind === 'citadel_exchange') return `${from}<->${to}`;
  const prefix = piece.type === 'P' ? '' : piece.type;
  const sep = kind === 'capture' ? 'x' : '-';
  const promo = promotionTo ? `=${promotionTo}` : '';
  const suffix =
    kind === 'pawn_of_pawns_rest'
      ? '[rest]'
      : kind === 'pawn_of_pawns_teleport'
        ? '[tp]'
        : kind === 'pawn_of_pawns_jump'
          ? '[jump]'
          : '';
  return `${prefix}${from}${sep}${to}${promo}${suffix}`;
}

function canPawnOfPawnsJumpTo(
  board: Map<SquareId, Piece>,
  ppFrom: SquareId,
  ppPiece: Piece,
  targetSq: SquareId,
): boolean {
  if (targetSq === ppFrom) return false;
  const occ = board.get(targetSq);
  if (occ && (isRoyalPiece(occ) || occ.restingAtEnd)) return false;

  const coord = squareIdToCoord(targetSq);
  const forward = ppPiece.color === 'w' ? 1 : -1;
  const fwdRank = coord.rank + forward;
  if (fwdRank < 0 || fwdRank >= BOARD_RANKS) return false;

  // Simulate placing jumped PP at targetSq
  const simBoard = cloneBoard(board);
  simBoard.delete(ppFrom);
  simBoard.set(targetSq, {
    ...ppPiece,
    pawnStage: 1,
    restingAtEnd: false,
  });

  const enemyTargets: SquareId[] = [];
  for (const df of [-1, 1]) {
    const tf = coord.file + df;
    if (!isMainCoord(tf, fwdRank)) continue;
    const tSq = coordToSquareId({ file: tf, rank: fwdRank });
    const tOcc = simBoard.get(tSq);
    if (tOcc && tOcc.color !== ppPiece.color && !tOcc.restingAtEnd) {
      enemyTargets.push(tSq);
    }
  }

  // Condition A: Fork of 2 enemy pieces
  if (enemyTargets.length >= 2) return true;

  // Condition B: Attacks 1 enemy non-royal piece that cannot capture PP or move to an unattacked square
  if (enemyTargets.length === 1) {
    const victimSq = enemyTargets[0]!;
    const victim = simBoard.get(victimSq)!;
    if (isRoyalPiece(victim)) return false;
    const victimMoves = getPieceReachableMainSquares(
      simBoard,
      squareIdToCoord(victimSq),
      victim,
      true,
      true,
    );
    const canEscape = victimMoves.some(
      (escapeSq) => escapeSq === targetSq || !isSquareAttackedBy(simBoard, escapeSq, ppPiece.color),
    );
    if (!canEscape) return true;
  }

  return false;
}

function generatePseudoLegalMoves(state: GameSnapshot, rules: RuleSet): Move[] {
  const moves: Move[] = [];
  const { board, turn } = state;
  const highestRoyal = getHighestRoyal(board, turn);
  const highestRoyalSq = highestRoyal?.[0] ?? null;

  for (const [fromSq, piece] of board.entries()) {
    if (piece.color !== turn) continue;

    // 1. Resting Pawn of Pawns (Stage 0 at far rank): only special jump moves
    if (piece.type === 'P' && piece.pawnKind === 'PP' && piece.restingAtEnd) {
      for (const targetSq of allMainSquareIds()) {
        if (canPawnOfPawnsJumpTo(board, fromSq, piece, targetSq)) {
          const captured = board.get(targetSq);
          moves.push({
            from: fromSq,
            to: targetSq,
            kind: 'pawn_of_pawns_jump',
            captured: captured && captured.color !== turn ? clonePiece(captured) : undefined,
            notation: buildNotation(piece, fromSq, targetSq, 'pawn_of_pawns_jump'),
          });
        }
      }
      continue;
    }

    const fromCoord = squareIdToCoord(fromSq);

    // 2. Main-board movement
    const targets = getPieceReachableMainSquares(board, fromCoord, piece, true, true);
    for (const toSq of targets) {
      const occ = board.get(toSq);
      const toCoord = squareIdToCoord(toSq);
      const isLastRank =
        piece.type === 'P' &&
        ((piece.color === 'w' && toCoord.rank === BOARD_RANKS - 1) ||
          (piece.color === 'b' && toCoord.rank === 0));

      if (isLastRank) {
        const promoType = getPromotionType(piece, rules);
        if (promoType) {
          moves.push({
            from: fromSq,
            to: toSq,
            kind: 'promotion',
            captured: occ ? clonePiece(occ) : undefined,
            promotionTo: promoType,
            notation: buildNotation(piece, fromSq, toSq, occ ? 'capture' : 'normal', promoType),
          });
        } else if (piece.pawnKind === 'PP' && rules.pawnOfPawnsVariant === 'historical_3_stage') {
          const stage = piece.pawnStage ?? 0;
          if (stage === 0) {
            moves.push({
              from: fromSq,
              to: toSq,
              kind: 'pawn_of_pawns_rest',
              captured: occ ? clonePiece(occ) : undefined,
              notation: buildNotation(piece, fromSq, toSq, 'pawn_of_pawns_rest'),
            });
          } else if (stage === 1) {
            const kingPawnStart = piece.color === 'w' ? 'f3' : 'f8';
            moves.push({
              from: fromSq,
              to: kingPawnStart,
              via: toSq,
              kind: 'pawn_of_pawns_teleport',
              captured: occ ? clonePiece(occ) : undefined,
              notation: buildNotation(piece, fromSq, kingPawnStart, 'pawn_of_pawns_teleport'),
            });
          }
        }
      } else {
        const kind: Move['kind'] = occ ? 'capture' : 'normal';
        moves.push({
          from: fromSq,
          to: toSq,
          kind,
          captured: occ ? clonePiece(occ) : undefined,
          notation: buildNotation(piece, fromSq, toSq, kind),
        });
      }
    }

    // 3. Citadel entry moves
    if (rules.citadelRule !== 'disabled' && isRoyalPiece(piece) && !isCitadelId(fromSq)) {
      const enemyCitadelCoord = turn === 'w' ? BLACK_CITADEL_COORD : WHITE_CITADEL_COORD;
      const enemyCitadelId = turn === 'w' ? BLACK_CITADEL_ID : WHITE_CITADEL_ID;
      const ownCitadelCoord = turn === 'w' ? WHITE_CITADEL_COORD : BLACK_CITADEL_COORD;
      const ownCitadelId = turn === 'w' ? WHITE_CITADEL_ID : BLACK_CITADEL_ID;

      // Enemy citadel: only highest-ranking royal may enter if empty
      if (
        fromSq === highestRoyalSq &&
        !board.has(enemyCitadelId) &&
        Math.abs(fromCoord.file - enemyCitadelCoord.file) <= 1 &&
        Math.abs(fromCoord.rank - enemyCitadelCoord.rank) <= 1
      ) {
        moves.push({
          from: fromSq,
          to: enemyCitadelId,
          kind: 'citadel_enter',
          notation: buildNotation(piece, fromSq, enemyCitadelId, 'citadel_enter'),
        });

        // Instead of drawing, the King may once send another royal in and take its square
        if (piece.type === 'K' && !state.citadelExchangeUsed[turn]) {
          for (const [royalSq, royal] of getRoyals(board, turn)) {
            if (royalSq === fromSq || isCitadelId(royalSq)) continue;
            moves.push({
              from: fromSq,
              to: royalSq,
              via: enemyCitadelId,
              kind: 'citadel_exchange',
              swappedPiece: clonePiece(royal),
              notation: buildNotation(piece, fromSq, royalSq, 'citadel_exchange'),
            });
          }
        }
      }

      // Own citadel: only Adventitious King (AK) under 'draw_with_adventitious_block'
      if (
        rules.citadelRule === 'draw_with_adventitious_block' &&
        piece.type === 'AK' &&
        !board.has(ownCitadelId) &&
        Math.abs(fromCoord.file - ownCitadelCoord.file) <= 1 &&
        Math.abs(fromCoord.rank - ownCitadelCoord.rank) <= 1
      ) {
        moves.push({
          from: fromSq,
          to: ownCitadelId,
          kind: 'citadel_enter',
          notation: buildNotation(piece, fromSq, ownCitadelId, 'citadel_enter'),
        });
      }
    }
  }

  return moves;
}

/** The once-per-game exchange of the King with a friendly non-royal piece */
function generateKingSwaps({ board, turn }: GameSnapshot): Move[] {
  const king = [...board].find(([sq, p]) => p.color === turn && p.type === 'K' && !isCitadelId(sq));
  if (!king) return [];
  const [from, kingPiece] = king;
  return [...board]
    .filter(([sq, p]) => p.color === turn && !isRoyalPiece(p) && !p.restingAtEnd && !isCitadelId(sq))
    .map(([to, ally]) => ({
      from,
      to,
      kind: 'king_swap' as const,
      swappedPiece: clonePiece(ally),
      notation: buildNotation(kingPiece, from, to, 'king_swap'),
    }));
}

function executeMoveOnBoard(
  snapshot: GameSnapshot,
  move: Move,
): {
  nextBoard: Map<SquareId, Piece>;
  capturedPiece?: Piece;
  isPawnMoveOrCapture: boolean;
  enteredEnemyCitadel: boolean;
} {
  const nextBoard = cloneBoard(snapshot.board);
  const movingPiece = nextBoard.get(move.from);
  if (!movingPiece) {
    throw new Error(`No piece on square ${move.from}`);
  }

  let capturedPiece: Piece | undefined = nextBoard.get(move.to);
  let isPawnMoveOrCapture = movingPiece.type === 'P' || Boolean(capturedPiece);
  let enteredEnemyCitadel = false;

  if (move.kind === 'king_swap') {
    const ally = nextBoard.get(move.to);
    if (!ally) throw new Error(`No friendly piece to swap on ${move.to}`);
    nextBoard.set(move.to, clonePiece(movingPiece));
    nextBoard.set(move.from, clonePiece(ally));
    return { nextBoard, capturedPiece: undefined, isPawnMoveOrCapture: false, enteredEnemyCitadel: false };
  }

  if (move.kind === 'citadel_exchange' && move.via) {
    const ally = nextBoard.get(move.to);
    if (!ally) throw new Error(`No friendly piece to exchange on ${move.to}`);
    nextBoard.set(move.via, clonePiece(ally));
    nextBoard.set(move.to, clonePiece(movingPiece));
    nextBoard.delete(move.from);
    return { nextBoard, capturedPiece: undefined, isPawnMoveOrCapture: false, enteredEnemyCitadel: false };
  }

  if (move.kind === 'pawn_of_pawns_teleport') {
    // Move PP via the far-rank square `move.via` directly to King's pawn start square (f3/f8) at stage 2
    nextBoard.delete(move.from);
    if (move.via) {
      const viaOcc = nextBoard.get(move.via);
      if (viaOcc && viaOcc.color !== movingPiece.color) {
        capturedPiece = clonePiece(viaOcc);
      }
      nextBoard.delete(move.via);
    }
    const destOcc = nextBoard.get(move.to);
    if (destOcc && isRoyalPiece(destOcc)) {
      // If a royal occupies King's pawn square, keep PP on far-rank square at stage 2
      nextBoard.set(move.via ?? move.from, { ...movingPiece, pawnStage: 2, restingAtEnd: false });
    } else {
      if (destOcc && destOcc.color !== movingPiece.color && !capturedPiece) {
        capturedPiece = clonePiece(destOcc);
      }
      nextBoard.set(move.to, { ...movingPiece, pawnStage: 2, restingAtEnd: false });
    }
    return { nextBoard, capturedPiece, isPawnMoveOrCapture: true, enteredEnemyCitadel: false };
  }

  nextBoard.delete(move.from);

  if (move.kind === 'promotion' && move.promotionTo) {
    nextBoard.set(move.to, {
      id: movingPiece.id,
      color: movingPiece.color,
      type: move.promotionTo,
    });
  } else if (move.kind === 'pawn_of_pawns_rest') {
    nextBoard.set(move.to, {
      ...movingPiece,
      restingAtEnd: true,
      pawnStage: 0,
    });
  } else if (move.kind === 'pawn_of_pawns_jump') {
    if (capturedPiece && capturedPiece.color === movingPiece.color) {
      // Friendly non-royal piece displaced off board (not an enemy capture)
      capturedPiece = undefined;
    }
    nextBoard.set(move.to, {
      ...movingPiece,
      restingAtEnd: false,
      pawnStage: 1,
    });
  } else if (move.kind === 'citadel_enter') {
    const enemyCitadelId = movingPiece.color === 'w' ? BLACK_CITADEL_ID : WHITE_CITADEL_ID;
    enteredEnemyCitadel = move.to === enemyCitadelId;
    nextBoard.set(move.to, clonePiece(movingPiece));
  } else {
    nextBoard.set(move.to, clonePiece(movingPiece));
  }

  if (move.captured && !capturedPiece) {
    capturedPiece = clonePiece(move.captured);
  }
  if (capturedPiece && capturedPiece.color === movingPiece.color) {
    capturedPiece = undefined;
  }
  if (capturedPiece) isPawnMoveOrCapture = true;

  return { nextBoard, capturedPiece, isPawnMoveOrCapture, enteredEnemyCitadel };
}

export function generateLegalMoves(state: GameState): Move[] {
  if (state.status !== 'active') return [];

  const { rules, turn } = state;
  const isLegal = (move: Move) => !isSideInCheck(executeMoveOnBoard(state, move).nextBoard, turn, rules);
  const legal = generatePseudoLegalMoves(state, rules).filter(isLegal);

  if (rules.kingSwapRule !== 'disabled' && !state.kingSwapUsed[turn]) {
    // Against check or, when no other legal move is left, against stalemate
    const allowed =
      rules.kingSwapRule === 'once_anytime' ||
      legal.length === 0 ||
      isSideInCheck(state.board, turn, rules);
    if (allowed) legal.push(...generateKingSwaps(state).filter(isLegal));
  }

  return legal;
}

export function isBareKing(board: Map<SquareId, Piece>, color: Color): boolean {
  let count = 0;
  let hasKing = false;
  for (const piece of board.values()) {
    if (piece.color === color) {
      count++;
      if (isRoyalPiece(piece)) hasKing = true;
    }
  }
  return hasKing && count === 1;
}

export function applyMove(state: GameState, candidate: Move | { from: SquareId; to: SquareId }): GameState {
  if (state.status !== 'active') {
    throw new Error(`Cannot play move when game status is "${state.status}"`);
  }

  const legalMoves = generateLegalMoves(state);
  const move = legalMoves.find((m) => {
    if (m.from !== candidate.from || m.to !== candidate.to) return false;
    if ('kind' in candidate && candidate.kind && m.kind !== candidate.kind) return false;
    // A teleporting pawn may reach the last rank by several squares, capturing or not
    if ('via' in candidate && candidate.via && m.via !== candidate.via) return false;
    return true;
  });

  if (!move) {
    throw new Error(`Illegal move from ${candidate.from} to ${candidate.to}`);
  }

  const prevSnapshot = createSnapshot(state.board, state);
  const { nextBoard, capturedPiece, isPawnMoveOrCapture, enteredEnemyCitadel } =
    executeMoveOnBoard(state, move);

  const nextTurn = oppositeColor(state.turn);
  const nextKingSwapUsed = {
    ...state.kingSwapUsed,
    ...(move.kind === 'king_swap' ? { [state.turn]: true } : {}),
  };
  const nextCitadelExchangeUsed = {
    ...state.citadelExchangeUsed,
    ...(move.kind === 'citadel_exchange' ? { [state.turn]: true } : {}),
  };
  const nextHalfMoveClock = isPawnMoveOrCapture ? 0 : state.halfMoveClock + 1;
  const nextFullMoveNumber = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const capturedByWhite = state.capturedByWhite.map(clonePiece);
  const capturedByBlack = state.capturedByBlack.map(clonePiece);
  if (capturedPiece) {
    if (state.turn === 'w') capturedByWhite.push(clonePiece(capturedPiece));
    else capturedByBlack.push(clonePiece(capturedPiece));
  }

  const nextCounts = new Map(state.positionCounts);
  const key = boardPositionKey({
    board: nextBoard,
    turn: nextTurn,
    kingSwapUsed: nextKingSwapUsed,
    citadelExchangeUsed: nextCitadelExchangeUsed,
  });
  const count = (nextCounts.get(key) ?? 0) + 1;
  nextCounts.set(key, count);

  const inCheck = isSideInCheck(nextBoard, nextTurn, state.rules) ? nextTurn : null;

  let status: GameState['status'] = 'active';
  let winner: Color | null = null;

  if (enteredEnemyCitadel) {
    status = 'draw_citadel';
    winner = null;
  } else {
    const nextTempState: GameState = {
      rules: state.rules,
      board: nextBoard,
      turn: nextTurn,
      kingSwapUsed: nextKingSwapUsed,
    citadelExchangeUsed: nextCitadelExchangeUsed,
      halfMoveClock: nextHalfMoveClock,
      fullMoveNumber: nextFullMoveNumber,
      positionCounts: nextCounts,
      status: 'active',
      winner: null,
      inCheck,
      capturedByWhite,
      capturedByBlack,
      moveHistory: state.moveHistory,
      undoStack: state.undoStack,
    };

    const opponentLegal = generateLegalMoves(nextTempState);
    if (opponentLegal.length === 0) {
      if (inCheck === nextTurn) {
        status = 'checkmate';
        winner = state.turn;
      } else {
        status = 'stalemate';
        winner = state.rules.stalemateOutcome === 'loss' ? state.turn : null;
      }
    } else if (
      state.rules.bareKingRule === 'loss_for_bare_king' &&
      isBareKing(nextBoard, nextTurn) &&
      !isBareKing(nextBoard, state.turn)
    ) {
      status = 'bare_king';
      winner = state.turn;
    } else if (state.rules.repetitionRule === 'threefold_draw' && count >= 3) {
      status = 'draw_repetition';
      winner = null;
    } else if (state.rules.fiftyMoveRule > 0 && nextHalfMoveClock >= state.rules.fiftyMoveRule * 2) {
      status = 'draw_fifty_move';
      winner = null;
    }
  }

  const fenAfter = toFEN({
    board: nextBoard,
    turn: nextTurn,
    kingSwapUsed: nextKingSwapUsed,
    citadelExchangeUsed: nextCitadelExchangeUsed,
    halfMoveClock: nextHalfMoveClock,
    fullMoveNumber: nextFullMoveNumber,
  });

  const record: MoveRecord = {
    move,
    notation: move.notation,
    fenAfter,
    color: state.turn,
    moveNumber: state.fullMoveNumber,
  };

  return {
    rules: state.rules,
    board: nextBoard,
    turn: nextTurn,
    kingSwapUsed: nextKingSwapUsed,
    citadelExchangeUsed: nextCitadelExchangeUsed,
    halfMoveClock: nextHalfMoveClock,
    fullMoveNumber: nextFullMoveNumber,
    positionCounts: nextCounts,
    status,
    winner,
    inCheck,
    capturedByWhite,
    capturedByBlack,
    moveHistory: [...state.moveHistory, record],
    undoStack: [...state.undoStack, prevSnapshot],
  };
}

export function undoMove(state: GameState): GameState {
  if (state.undoStack.length === 0) {
    throw new Error('No moves to undo');
  }
  const prev = state.undoStack[state.undoStack.length - 1]!;
  return {
    rules: state.rules,
    board: cloneBoard(prev.board),
    turn: prev.turn,
    kingSwapUsed: { ...prev.kingSwapUsed },
    citadelExchangeUsed: { ...prev.citadelExchangeUsed },
    halfMoveClock: prev.halfMoveClock,
    fullMoveNumber: prev.fullMoveNumber,
    positionCounts: new Map(prev.positionCounts),
    status: prev.status,
    winner: prev.winner,
    inCheck: prev.inCheck,
    capturedByWhite: prev.capturedByWhite.map(clonePiece),
    capturedByBlack: prev.capturedByBlack.map(clonePiece),
    moveHistory: state.moveHistory.slice(0, -1),
    undoStack: state.undoStack.slice(0, -1),
  };
}
