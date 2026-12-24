import React, { useEffect, useMemo, useState } from 'react';
import { generateLegalMoves, type Move, type Piece } from '@temur/engine';
import { uz } from '../i18n';
import { EXERCISES, playExercise, startExercise } from '../lesson';
import type { SoundKind } from '../sound';
import { BoardView } from './BoardView';
import { Icon } from './Icons';
import { PieceIcon } from './PieceIcon';

/** Long enough to see where the piece went before everything returns to its place */
const RETRY_AFTER_MS = 900;

interface LessonScreenProps {
  showCoords: boolean;
  onSound: (kind: SoundKind) => void;
  onInspectPiece: (piece: Piece) => void;
  /** The learner has reached the last page */
  onDone: () => void;
  onPlay: () => void;
  onExit: () => void;
}

/** Small exercises on the real board, one for each piece ordinary chess does not have */
export const LessonScreen: React.FC<LessonScreenProps> = ({
  showCoords,
  onSound,
  onInspectPiece,
  onDone,
  onPlay,
  onExit,
}) => {
  const [step, setStep] = useState(0);
  const exercise = EXERCISES[step];
  const [state, setState] = useState(() => startExercise(EXERCISES[0]!));
  const [movesMade, setMovesMade] = useState(0);
  const [lastMove, setLastMove] = useState<Pick<Move, 'from' | 'to'> | null>(null);
  const [result, setResult] = useState<'solved' | 'failed' | 'retry' | null>(null);
  const legalMoves = useMemo(() => generateLegalMoves(state), [state]);

  const open = (next: number) => {
    setStep(next);
    setMovesMade(0);
    setLastMove(null);
    setResult(null);
    if (EXERCISES[next]) setState(startExercise(EXERCISES[next]));
    else onDone();
  };

  useEffect(() => {
    if (result !== 'failed' || !exercise) return;
    const id = window.setTimeout(() => {
      setState(startExercise(exercise));
      setMovesMade(0);
      setLastMove(null);
      setResult('retry');
    }, RETRY_AFTER_MS);
    return () => clearTimeout(id);
  }, [result, exercise]);

  const topbar = (status: string) => (
    <div className="game-topbar">
      <button type="button" className="icon-btn" onClick={onExit} aria-label={uz.lesson.exit}>
        <Icon name="back" />
      </button>
      <span className="turn-status">{status}</span>
    </div>
  );

  if (!exercise) {
    return (
      <div className="lesson-done">
        {topbar('')}
        <div className="end-banner">
          <strong>{uz.lesson.doneTitle}</strong>
          <span>{uz.lesson.doneText}</span>
          <div className="button-row">
            <button type="button" className="btn btn-gold" onClick={onPlay}>
              {uz.lesson.play}
            </button>
            <button type="button" className="btn btn-on-dark" onClick={onExit}>
              {uz.game.backToHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleMove = (move: Move) => {
    const next = playExercise(exercise, state, move);
    const made = movesMade + 1;
    setState(next.state);
    setMovesMade(made);
    setLastMove({ from: move.from, to: move.to });
    setResult(next.solved ? 'solved' : made >= exercise.moves ? 'failed' : null);
    onSound(next.solved ? 'win' : move.captured ? 'capture' : 'move');
  };

  const { title, text } = uz.lesson.steps[exercise.id];
  const feedback =
    result === 'solved'
      ? uz.lesson.solved
      : result === 'retry'
        ? uz.lesson.retry
        : movesMade > 0 && result === null
          ? uz.lesson.goOn
          : '';

  return (
    <div className="game-layout">
      {topbar(uz.lesson.progress.replace('{step}', String(step + 1)).replace('{total}', String(EXERCISES.length)))}
      <div className="game-board-col">
        <BoardView
          // A new exercise is a new position, not a continuation: nothing slides over from the last one
          key={exercise.id}
          state={state}
          legalMoves={legalMoves}
          flipped={false}
          showCoords={showCoords}
          interactive={result === null || result === 'retry'}
          playerColor="w"
          lastMove={lastMove}
          onMove={handleMove}
          onInspectPiece={onInspectPiece}
        />
      </div>
      <div className="game-side">
        <div className="panel lesson-task">
          <PieceIcon type={exercise.icon} color="w" size={52} />
          <div>
            <h2 className="panel-title">{title}</h2>
            <p>{text}</p>
          </div>
        </div>
        <p className={result === 'solved' ? 'lesson-feedback is-solved' : 'lesson-feedback'} role="status">
          {feedback}
        </p>
        <button
          type="button"
          className={result === 'solved' ? 'btn btn-primary btn-wide' : 'btn btn-quiet btn-wide'}
          onClick={() => open(step + 1)}
        >
          {result !== 'solved'
            ? uz.lesson.skip
            : step === EXERCISES.length - 1
              ? uz.lesson.finish
              : uz.lesson.next}
        </button>
      </div>
    </div>
  );
};
