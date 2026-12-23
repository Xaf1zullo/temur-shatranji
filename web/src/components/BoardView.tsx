import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, type Transition } from 'motion/react';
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

const BoardPiece = memo<{ tracked: TrackedPiece; flipped: boolean; selected: boolean }>(
  ({ tracked, flipped, selected }) => {
    const { piece, sq, moves, justMoved } = tracked;
    const pos = piecePosition(sq, flipped);
    const x = `${pos.x * 100}%`;
    const y = `${pos.y * 100}%`;
    const hops = moves > 0 && LEAPERS.has(piece.type);

    return (
      <m.div
        className="board-piece"
        style={{ width: `${100 / BOARD_WIDTH}%`, zIndex: justMoved ? 2 : 1 }}
        initial={{ x, y, opacity: 0, scale: 0.5 }}
        animate={{ x, y, opacity: 1, scale: 1 }}
        exit={CAPTURED}
        transition={PIECE_TRANSITION}
      >
        {/* A new key replays the CSS hop on every move */}
        <div key={hops ? moves : 0} className={hops ? 'piece-hop' : undefined}>
          <div className={selected ? 'piece-art piece-lifted' : 'piece-art'}>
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
  onMove,
  onInspectPiece,
}) => {
  const [selectedSq, setSelectedSq] = useState<SquareId | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const didLongPress = useRef(false);
  const pieces = useTrackedPieces(state.board);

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

  const handlePointerDown = (piece: Piece | undefined) => {
    didLongPress.current = false;
    clearLongPress();
    if (!piece) return;
    longPressTimer.current = window.setTimeout(() => {
      didLongPress.current = true;
      onInspectPiece(piece);
    }, 430);
  };

  const handleSquareClick = (sq: SquareId) => {
    if (didLongPress.current) {
      didLongPress.current = false;
      return;
    }
    if (!interactive) return;

    const targetMove = targetMap.get(sq);
    if (targetMove) {
      setSelectedSq(null);
      onMove(targetMove);
      return;
    }

    const piece = state.board.get(sq);
    if (piece && piece.color === state.turn && (!playerColor || playerColor === state.turn)) {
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
      target && (target.kind === 'king_swap' ? 'cell-target cell-swap' : 'cell-target'),
      target && piece && 'cell-capture',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        key={sq}
        type="button"
        className={classes}
        onClick={() => handleSquareClick(sq)}
        onPointerDown={() => handlePointerDown(piece)}
        onPointerUp={clearLongPress}
        onPointerLeave={clearLongPress}
        onPointerCancel={clearLongPress}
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
    <div className="board">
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
            <BoardPiece key={t.key} tracked={t} flipped={flipped} selected={selectedSq === t.sq} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
