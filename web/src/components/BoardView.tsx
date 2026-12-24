import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, useMotionValue, type Transition } from 'motion/react';
import * as m from 'motion/react-m';
import {
  BLACK_CITADEL_ID,
  WHITE_CITADEL_ID,
  coordToSquareId,
  squareIdToCoord,
  type Color,
  type GameState,
  type Move,
  type Piece,
  type PieceType,
  type SquareId,
} from '@temur/engine';
import { uz } from '../i18n';
import { GateIcon } from './Icons';
import { PieceIcon } from './PieceIcon';
import { trackPieces, type TrackedPiece } from './pieceTracker';

interface BoardViewProps {
  state: GameState;
  legalMoves: Move[];
  flipped: boolean;
  showCoords: boolean;
  interactive: boolean;
  playerColor?: Color | null;
  lastMove?: { from: SquareId; to: SquareId } | null;
  /** A suggested move, drawn as an arrow */
  hint?: { from: SquareId; to: SquareId } | null;
  /** A move that turned out badly, drawn as a red arrow */
  wrongMove?: { from: SquareId; to: SquareId } | null;
  onSelect?: (sq: SquareId | null) => void;
  onMove: (move: Move) => void;
  onInspectPiece: (piece: Piece) => void;
}

/** Citadel columns are narrower than the 11 board files; must match .board-grid in styles.css */
const CITADEL_WIDTH = 0.8;
const BOARD_WIDTH = 11 + 2 * CITADEL_WIDTH;

/** Pieces that jump over others hop; the rest slide, so the motion shows the rule */
const LEAPERS = new Set<PieceType>(['N', 'C', 'E', 'D']);

const PIECE_TRANSITION: Transition = {
  x: { type: 'spring', stiffness: 420, damping: 36 },
  y: { type: 'spring', stiffness: 420, damping: 36 },
  opacity: { duration: 0.14 },
  scale: { duration: 0.18 },
};
const PLACED_BY_HAND: Transition = { duration: 0 };

/** How far the pointer travels before a press becomes a drag, so a shaky tap stays a tap */
const DRAG_START_PX = { mouse: 4, touch: 8 };
/** A piece may be let go slightly outside its square, measured in squares from the centre */
const DROP_REACH = 0.75;
const LONG_PRESS_MS = 430;

const CAPTURED = { opacity: 0, scale: 0.5, transition: { duration: 0.16, delay: 0.07 } };

/** Left and top of a piece, measured in piece widths from the board's corner */
function piecePosition(sq: SquareId, flipped: boolean): { x: number; y: number } {
  const { file, rank } = squareIdToCoord(sq);
  const col = flipped ? 10 - file : file;
  const x =
    col < 0
      ? (CITADEL_WIDTH - 1) / 2
      : col > 10
        ? CITADEL_WIDTH + 11 + (CITADEL_WIDTH - 1) / 2
        : CITADEL_WIDTH + col;
  return { x, y: flipped ? rank : 9 - rank };
}

interface BoardPieceProps {
  tracked: TrackedPiece;
  flipped: boolean;
  selected: boolean;
  /** Its picture is following the pointer */
  dragged: boolean;
  /** It was dropped on this square, so it is already there: no slide or hop */
  placedByHand: boolean;
}

const BoardPiece = memo<BoardPieceProps>(
  ({ tracked, flipped, selected, dragged, placedByHand }) => {
    const { piece, sq, moves, justMoved } = tracked;
    const pos = piecePosition(sq, flipped);
    const x = `${pos.x * 100}%`;
    const y = `${pos.y * 100}%`;
    const handMove = useRef(0);
    if (placedByHand) handMove.current = moves;
    const hops = moves > 0 && LEAPERS.has(piece.type) && handMove.current !== moves;

    return (
      <m.div
        className="board-piece"
        style={{ width: `${100 / BOARD_WIDTH}%`, zIndex: justMoved ? 2 : 1 }}
        initial={{ x, y, opacity: 0, scale: 0.5 }}
        animate={{ x, y, opacity: 1, scale: 1 }}
        exit={CAPTURED}
        transition={placedByHand ? PLACED_BY_HAND : PIECE_TRANSITION}
      >
        {/* A new key replays the CSS hop on every move */}
        <div key={hops ? moves : 0} className={hops ? 'piece-hop' : undefined}>
          <div
            className={dragged ? 'piece-art piece-dragged' : selected ? 'piece-art piece-lifted' : 'piece-art'}
          >
            <PieceIcon
              type={piece.type}
              color={piece.color}
              pawnKind={piece.pawnKind}
              restingAtEnd={piece.restingAtEnd}
              size="100%"
            />
          </div>
        </div>
      </m.div>
    );
  },
);

type Point = ReturnType<typeof piecePosition>;

/** Drawn from square centre to square centre, in units of one square */
const Arrow: React.FC<{ from: Point; to: Point; wrong?: boolean }> = ({ from, to, wrong }) => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const shaft = length - 0.42;
  return (
    <svg className={wrong ? 'hint-arrow is-wrong' : 'hint-arrow'} viewBox={`0 0 ${BOARD_WIDTH} 10`}>
      <path
        d={`M0.3-0.09H${shaft}V-0.28L${length} 0L${shaft} 0.28V0.09H0.3Z`}
        transform={`translate(${from.x + 0.5} ${from.y + 0.5}) rotate(${angle})`}
      />
    </svg>
  );
};

function useTrackedPieces(board: Map<SquareId, Piece>): TrackedPiece[] {
  const shown = useRef<TrackedPiece[]>([]);
  const nextKey = useRef(1);
  const tracked = useMemo(
    () => trackPieces(shown.current, board, () => nextKey.current++),
    [board],
  );
  useEffect(() => {
    shown.current = tracked;
  }, [tracked]);
  return tracked;
}

export const BoardView: React.FC<BoardViewProps> = ({
  state,
  legalMoves,
  flipped,
  showCoords,
  interactive,
  playerColor,
  lastMove,
  hint,
  wrongMove,
  onSelect,
  onMove,
  onInspectPiece,
}) => {
  const [selectedSq, setSelectedSq] = useState<SquareId | null>(null);
  const longPressTimer = useRef<number | null>(null);
  // A press that turned into something else must not also count as a click
  const skipClick = useRef(false);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const press = useRef<{ sq: SquareId; pointerId: number; x: number; y: number; at: number } | null>(null);
  const [drag, setDrag] = useState<{ sq: SquareId; piece: Piece; touch: boolean } | null>(null);
  const [dropTarget, setDropTarget] = useState<SquareId | null>(null);
  const [placed, setPlaced] = useState<{ pieceId: string; sq: SquareId } | null>(null);
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const pieces = useTrackedPieces(state.board);

  useEffect(() => onSelect?.(selectedSq), [onSelect, selectedSq]);

  const targetMap = new Map<SquareId, Move>();
  if (selectedSq) {
    for (const move of legalMoves) {
      if (move.from === selectedSq) targetMap.set(move.to, move);
    }
  }

  const clearLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const isMovable = (piece: Piece | undefined): piece is Piece =>
    interactive && piece?.color === state.turn && (!playerColor || playerColor === state.turn);

  const handlePointerDown = (e: React.PointerEvent, sq: SquareId, piece: Piece | undefined) => {
    skipClick.current = false;
    clearLongPress();
    if (!piece || !e.isPrimary || e.button > 0) return;
    if (isMovable(piece)) {
      // The player may hold the piece while thinking, then drag it: whether this was a long
      // press is known only on release
      press.current = { sq, pointerId: e.pointerId, x: e.clientX, y: e.clientY, at: Date.now() };
      return;
    }
    longPressTimer.current = window.setTimeout(() => {
      skipClick.current = true;
      onInspectPiece(piece);
    }, LONG_PRESS_MS);
  };

  /** The legal destination under the pointer, or the nearest one just outside it */
  const findDropTarget = (from: SquareId, x: number, y: number, square: number): Move | null => {
    let best: Move | null = null;
    let bestDistance = Infinity;
    const distanceTo = (sq: SquareId) => {
      const pos = piecePosition(sq, flipped);
      return Math.max(Math.abs(x / square - pos.x - 0.5), Math.abs(y / square - pos.y - 0.5));
    };
    if (distanceTo(from) <= 0.5) return null;
    for (const move of legalMoves) {
      if (move.from !== from) continue;
      const distance = distanceTo(move.to);
      if (distance <= DROP_REACH && distance < bestDistance) {
        best = move;
        bestDistance = distance;
      }
    }
    return best;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const start = press.current;
    const board = boardRef.current;
    if (!start || !board || e.pointerId !== start.pointerId) return;
    const touch = e.pointerType !== 'mouse';
    if (!drag) {
      const travelled = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (travelled < DRAG_START_PX[touch ? 'touch' : 'mouse']) return;
      const piece = state.board.get(start.sq);
      if (!isMovable(piece)) {
        press.current = null;
        return;
      }
      skipClick.current = true;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      setSelectedSq(start.sq);
      setDrag({ sq: start.sq, piece, touch });
    }

    const rect = board.getBoundingClientRect();
    const square = rect.width / BOARD_WIDTH;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Under a finger the piece is twice as big and held above it, where it can be seen
    const size = touch ? 2 : 1.2;
    dragX.set(x - (size * square) / 2);
    dragY.set(y - (touch ? size * 1.05 : size / 2) * square);
    setDropTarget(findDropTarget(start.sq, x, y, square)?.to ?? null);
  };

  const endPress = () => {
    clearLongPress();
    press.current = null;
    setDrag(null);
    setDropTarget(null);
    // The click, if there is one, comes right after this event
    window.setTimeout(() => {
      skipClick.current = false;
    }, 0);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const start = press.current;
    const board = boardRef.current;
    if (start && e.pointerId !== start.pointerId) return;
    if (drag && start && board && interactive) {
      const rect = board.getBoundingClientRect();
      const move = findDropTarget(
        start.sq,
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width / BOARD_WIDTH,
      );
      if (move) {
        setSelectedSq(null);
        setPlaced({ pieceId: drag.piece.id, sq: move.to });
        onMove(move);
      }
    } else if (start && Date.now() - start.at >= LONG_PRESS_MS) {
      const piece = state.board.get(start.sq);
      skipClick.current = true;
      if (piece) onInspectPiece(piece);
    }
    endPress();
  };

  const handleSquareClick = (sq: SquareId) => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (!interactive) return;

    const targetMove = targetMap.get(sq);
    if (targetMove) {
      setSelectedSq(null);
      setPlaced(null);
      onMove(targetMove);
      return;
    }

    const piece = state.board.get(sq);
    if (isMovable(piece)) {
      setSelectedSq(selectedSq === sq ? null : sq);
    } else {
      setSelectedSq(null);
    }
  };

  // Rows top to bottom and files left to right, as the viewer sees them
  const ranks = Array.from({ length: 10 }, (_, i) => (flipped ? i : 9 - i));
  const files = Array.from({ length: 11 }, (_, i) => (flipped ? 10 - i : i));

  const renderCell = (sq: SquareId) => {
    const { file, rank } = squareIdToCoord(sq);
    const citadelOwner: Color | null =
      sq === WHITE_CITADEL_ID ? 'w' : sq === BLACK_CITADEL_ID ? 'b' : null;
    const piece = state.board.get(sq);
    const target = targetMap.get(sq);
    const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
    const isChecked =
      piece && piece.color === state.inCheck && ['K', 'PR', 'AK'].includes(piece.type);

    const classes = [
      'board-cell',
      citadelOwner
        ? `citadel-cell ${(file < 0) !== flipped ? 'citadel-left' : 'citadel-right'}`
        : (file + rank) % 2 === 0
          ? 'cell-dark'
          : 'cell-light',
      isLast && 'cell-last',
      selectedSq === sq && 'cell-selected',
      isChecked && 'cell-check',
      target && (target.swappedPiece ? 'cell-target cell-swap' : 'cell-target'),
      target && piece && 'cell-capture',
      isMovable(piece) && 'cell-movable',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        key={sq}
        type="button"
        className={classes}
        onClick={() => handleSquareClick(sq)}
        onPointerDown={(e) => handlePointerDown(e, sq, piece)}
        onPointerLeave={clearLongPress}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={
          citadelOwner
            ? citadelOwner === 'w'
              ? uz.game.citadelWhite
              : uz.game.citadelBlack
            : sq
        }
      >
        {showCoords && !citadelOwner && rank === ranks[9] && (
          <span className="coord-file">{sq[0]}</span>
        )}
        {showCoords && !citadelOwner && file === files[0] && (
          <span className="coord-rank">{rank + 1}</span>
        )}
        {citadelOwner && !piece && <GateIcon />}
        {target && !piece && <span className="move-dot" />}
      </button>
    );
  };

  /** z9 stands beside rank 9 and l2 beside rank 2; every other side slot is empty */
  const renderSide = (rank: number, side: 'left' | 'right') => {
    const citadel = rank === 8 ? BLACK_CITADEL_ID : rank === 1 ? WHITE_CITADEL_ID : null;
    const citadelSide = (citadel === BLACK_CITADEL_ID) !== flipped ? 'left' : 'right';
    return citadel && citadelSide === side ? renderCell(citadel) : <div aria-hidden="true" />;
  };

  return (
    <div
      className={drag ? 'board is-dragging' : 'board'}
      ref={boardRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={endPress}
    >
      <div className="board-grid" role="grid" aria-label="Temur Shatranji taxtasi">
        {ranks.map((rank) => (
          <React.Fragment key={rank}>
            {renderSide(rank, 'left')}
            {files.map((file) => renderCell(coordToSquareId({ file, rank })))}
            {renderSide(rank, 'right')}
          </React.Fragment>
        ))}
      </div>
      <div className="board-pieces" aria-hidden="true">
        <AnimatePresence initial={false}>
          {pieces.map((t) => (
            <BoardPiece
              key={t.key}
              tracked={t}
              flipped={flipped}
              selected={selectedSq === t.sq}
              dragged={drag?.sq === t.sq}
              placedByHand={placed?.sq === t.sq && placed.pieceId === t.piece.id}
            />
          ))}
        </AnimatePresence>
        {wrongMove && (
          <Arrow wrong from={piecePosition(wrongMove.from, flipped)} to={piecePosition(wrongMove.to, flipped)} />
        )}
        {hint && <Arrow from={piecePosition(hint.from, flipped)} to={piecePosition(hint.to, flipped)} />}
        {dropTarget && (
          <div
            className="drop-halo"
            style={{
              width: `${100 / BOARD_WIDTH}%`,
              left: `${(piecePosition(dropTarget, flipped).x / BOARD_WIDTH) * 100}%`,
              top: `${piecePosition(dropTarget, flipped).y * 10}%`,
            }}
          />
        )}
        {drag && (
          <m.div
            className="drag-piece"
            style={{ x: dragX, y: dragY, width: `${((drag.touch ? 2 : 1.2) / BOARD_WIDTH) * 100}%` }}
          >
            <PieceIcon type={drag.piece.type} color={drag.piece.color} pawnKind={drag.piece.pawnKind} size="100%" />
          </m.div>
        )}
      </div>
    </div>
  );
};
