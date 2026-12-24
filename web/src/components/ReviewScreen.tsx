import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toFEN, type Color, type GameState, type Piece } from '@temur/engine';
import type { Mistake, ReviewRequest } from '../ai/review';
import { describeMistake } from '../coach';
import { uz } from '../i18n';
import { BoardView } from './BoardView';
import { Icon } from './Icons';

interface ReviewScreenProps {
  /** The finished game */
  state: GameState;
  positions: GameState[];
  /** Whose mistakes to show; null when both sides played on this screen */
  playerColor: Color | null;
  startFlipped: boolean;
  showCoords: boolean;
  onInspectPiece: (piece: Piece) => void;
  /** Starts the search for the biggest mistake; returns a way to stop it */
  onAnalyse: (
    request: ReviewRequest,
    onProgress: (done: number) => void,
    onResult: (mistake: Mistake | null) => void,
  ) => () => void;
  onExit: () => void;
}

const noop = () => {};

/** A finished game, move by move, with its biggest mistake */
export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  state,
  positions,
  playerColor,
  startFlipped,
  showCoords,
  onInspectPiece,
  onAnalyse,
  onExit,
}) => {
  const last = positions.length - 1;
  const [ply, setPly] = useState(last);
  const [flipped, setFlipped] = useState(startFlipped);
  const [progress, setProgress] = useState(0);
  /** undefined while it is being looked for */
  const [mistake, setMistake] = useState<Mistake | null | undefined>(undefined);
  const hasBrowsed = useRef(false);
  const moveList = useRef<HTMLOListElement>(null);
  const currentMove = useRef<HTMLButtonElement | null>(null);

  const goTo = (next: number) => {
    hasBrowsed.current = true;
    setPly(Math.max(0, Math.min(last, next)));
  };

  useEffect(
    () =>
      onAnalyse(
        { fens: positions.map(toFEN), drawn: state.status.startsWith('draw_') && state.status !== 'draw_agreement', color: playerColor },
        setProgress,
        (found) => {
          setMistake(found);
          // Someone already looking through the game is not pulled away from it
          if (found && !hasBrowsed.current) setPly(found.ply);
        },
      ),
    // One game, one analysis: the screen is mounted anew for every review
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goTo(ply - 1);
      if (e.key === 'ArrowRight') goTo(ply + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Only the list scrolls: scrollIntoView could move the whole page as well
  useEffect(() => {
    const list = moveList.current!;
    const move = currentMove.current;
    list.scrollLeft = move ? move.offsetLeft - (list.clientWidth - move.offsetWidth) / 2 : 0;
    list.scrollTop = move ? move.offsetTop - (list.clientHeight - move.offsetHeight) / 2 : 0;
  }, [ply]);

  const mistakeText = useMemo(
    () => (mistake ? describeMistake(state, positions, mistake, playerColor === null) : null),
    [mistake, playerColor, positions, state],
  );
  const atMistake = mistake?.ply === ply;
  const played = state.moveHistory[ply]?.move;
  const before = state.moveHistory[ply - 1]?.move;

  return (
    <div className="game-layout">
      <div className="game-topbar">
        <button type="button" className="icon-btn" onClick={onExit} aria-label={uz.review.exit}>
          <Icon name="back" />
        </button>
        <span className="turn-status">{uz.review.title}</span>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setFlipped((f) => !f)}
          aria-label={uz.game.flipBoard}
        >
          <Icon name="flip" />
        </button>
      </div>

      <div className="game-board-col">
        <BoardView
          state={positions[ply]!}
          legalMoves={[]}
          flipped={flipped}
          showCoords={showCoords}
          interactive={false}
          lastMove={before ?? null}
          hint={atMistake ? mistake.better : null}
          wrongMove={atMistake ? played : null}
          onMove={noop}
          onInspectPiece={onInspectPiece}
        />
      </div>

      <div className="game-side">
        <div className="coach review-verdict" role="status">
          {mistake === undefined ? (
            <p>{uz.review.searching.replace('{percent}', String(Math.round(progress * 100)))}</p>
          ) : mistakeText === null ? (
            <p>{uz.review.noMistake}</p>
          ) : (
            <>
              <p>{mistakeText}</p>
              {!atMistake && (
                <button type="button" className="btn btn-gold" onClick={() => goTo(mistake!.ply)}>
                  {uz.review.show}
                </button>
              )}
            </>
          )}
        </div>

        <div className="review-controls">
          {(
            [
              ['first', 0],
              ['previous', ply - 1],
              ['following', ply + 1],
              ['last', last],
            ] as const
          ).map(([name, target]) => (
            <button
              key={name}
              type="button"
              className="btn btn-quiet"
              aria-label={uz.review[name]}
              disabled={Math.max(0, Math.min(last, target)) === ply}
              onClick={() => goTo(target)}
            >
              <Icon name={name} />
            </button>
          ))}
        </div>

        <ol ref={moveList} className="moves-list review-moves" aria-label={uz.game.moves}>
          {state.moveHistory.map((record, i) => (
            <li key={i} className="review-move">
              {record.color === 'w' && <span className="move-number">{record.moveNumber}</span>}
              <button
                type="button"
                ref={ply === i + 1 ? currentMove : undefined}
                aria-current={ply === i + 1 ? 'step' : undefined}
                className={mistake?.ply === i ? 'is-mistake' : undefined}
                onClick={() => goTo(i + 1)}
              >
                {record.notation}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
