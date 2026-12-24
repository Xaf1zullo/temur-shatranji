import React, { useEffect, useMemo, useState } from 'react';
import { TamerlaneGame, applyMove, generateLegalMoves, type GameState, type Move, type Piece } from '@temur/engine';
import { uz } from '../i18n';
import type { Puzzle } from '../puzzles';
import type { SoundKind } from '../sound';
import { BoardView } from './BoardView';
import { Icon } from './Icons';

const RETRY_AFTER_MS = 900;
const ANSWER_AFTER_MS = 600;

interface PuzzleScreenProps {
  puzzle: Puzzle;
  streak: number;
  showCoords: boolean;
  onSound: (kind: SoundKind) => void;
  onInspectPiece: (piece: Piece) => void;
  onSolved: () => void;
  onExit: () => void;
}

const isSame = (a: Puzzle['moves'][number], b: Move) =>
  a.from === b.from && a.to === b.to && a.kind === b.kind && (!a.via || a.via === b.via);

/** Win in one or two moves; Black's answer is played by itself */
export const PuzzleScreen: React.FC<PuzzleScreenProps> = ({
  puzzle,
  streak,
  showCoords,
  onSound,
  onInspectPiece,
  onSolved,
  onExit,
}) => {
  const [state, setState] = useState<GameState>(() => TamerlaneGame.fromFEN(puzzle.fen).getState());
  /** How many moves of the solution are on the board */
  const [done, setDone] = useState(0);
  const [lastMove, setLastMove] = useState<Pick<Move, 'from' | 'to'> | null>(null);
  /** The position to go back to while a wrong move is being shown */
  const [wrongFrom, setWrongFrom] = useState<GameState | null>(null);
  const [feedback, setFeedback] = useState<'wrong' | 'good' | 'solved' | null>(null);
  const [showHint, setShowHint] = useState(false);
  const legalMoves = useMemo(() => generateLegalMoves(state), [state]);
  const answering = done === 1 && feedback !== 'solved';

  useEffect(() => {
    if (!wrongFrom) return;
    const id = window.setTimeout(() => {
      setState(wrongFrom);
      setLastMove(null);
      setWrongFrom(null);
    }, RETRY_AFTER_MS);
    return () => clearTimeout(id);
  }, [wrongFrom]);

  useEffect(() => {
    if (!answering) return;
    const id = window.setTimeout(() => {
      const answer = puzzle.moves[1]!;
      setState((s) => applyMove(s, answer as Move));
      setLastMove(answer);
      setDone(2);
      onSound('move');
    }, ANSWER_AFTER_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answering, puzzle]);

  const handleMove = (move: Move) => {
    const next = applyMove(state, move);
    setState(next);
    setLastMove(move);
    setShowHint(false);
    if (next.winner === 'w') {
      setFeedback('solved');
      onSound('win');
      onSolved();
    } else if (done === 0 && puzzle.moves.length > 1 && isSame(puzzle.moves[0]!, move)) {
      setFeedback('good');
      setDone(1);
      onSound(move.captured ? 'capture' : 'move');
    } else {
      setFeedback('wrong');
      setWrongFrom(state);
      onSound('move');
    }
  };

  const t = uz.puzzle;
  const movesLeft = puzzle.moves.length === 1 || done === 2 ? 1 : 2;
  const feedbackText =
    feedback === 'solved' ? t.solved : feedback === 'wrong' ? t.wrong : feedback === 'good' ? t.good : '';

  return (
    <div className="game-layout">
      <div className="game-topbar">
        <button type="button" className="icon-btn" onClick={onExit} aria-label={uz.game.backToHome}>
          <Icon name="back" />
        </button>
        <span className="turn-status">{t.title}</span>
      </div>
      <div className="game-board-col">
        <BoardView
          state={state}
          legalMoves={legalMoves}
          flipped={false}
          showCoords={showCoords}
          interactive={!wrongFrom && !answering && feedback !== 'solved'}
          playerColor="w"
          lastMove={lastMove}
          hint={showHint && !wrongFrom ? puzzle.moves[done] : null}
          onMove={handleMove}
          onInspectPiece={onInspectPiece}
        />
      </div>
      <div className="game-side">
        <div className="panel puzzle-task">
          <h2 className="panel-title">{feedback === 'solved' ? t.solvedTitle : t.goal.replace('{n}', String(movesLeft))}</h2>
          <p>
            {feedback === 'solved'
              ? t.solvedText.replace('{streak}', String(streak))
              : state.kingSwapUsed.b
                ? t.rule
                : `${t.rule} ${t.swapLeft}`}
          </p>
        </div>
        <p className={feedback === 'solved' ? 'lesson-feedback is-solved' : 'lesson-feedback'} role="status">
          {feedbackText}
        </p>
        {feedback === 'solved' ? (
          <button type="button" className="btn btn-primary btn-wide" onClick={onExit}>
            {uz.game.backToHome}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-quiet btn-wide"
            disabled={showHint || answering || wrongFrom !== null}
            onClick={() => setShowHint(true)}
          >
            <Icon name="hint" size={18} />
            {uz.game.hint}
          </button>
        )}
      </div>
    </div>
  );
};
