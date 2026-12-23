import React from 'react';
import * as m from 'motion/react-m';
import { createEmptyState, generateLegalMoves } from '@temur/engine';
import type { PawnKind, PieceType } from '@temur/engine';
import { uz } from '../i18n';
import { Icon } from './Icons';
import { PieceIcon } from './PieceIcon';

const BACKDROP = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.16 } };
const SHEET = {
  initial: { y: 48 },
  animate: { y: 0 },
  exit: { y: 48 },
  transition: { type: 'spring', stiffness: 420, damping: 34 },
} as const;

interface PieceGuideModalProps {
  pieceType: PieceType;
  pawnKind?: PawnKind;
  onClose: () => void;
}

/**
 * Displays the Uzbek name, historical name, description, and an interactive
 * 9x9 movement diagram centered on f5 generated directly
 * from @temur/engine's legal move rules!
 */
export const PieceGuideModal: React.FC<PieceGuideModalProps> = ({
  pieceType,
  pawnKind,
  onClose,
}) => {
  const info = uz.pieces[pieceType];
  const pawnLabel = pawnKind ? uz.pawns[pawnKind] : null;

  // Generate exact legal destinations around f5 (file 5, rank 4) on an empty board
  const state = createEmptyState({ citadelRule: 'disabled', kingSwapRule: 'disabled' }, { turn: 'w' });
  state.board.set('a1', { id: 'wK', color: 'w', type: 'K' });
  state.board.set('k10', { id: 'bK', color: 'b', type: 'K' });
  if (pieceType === 'K') state.board.delete('a1');
  state.board.set('f5', {
    id: 'preview',
    color: 'w',
    type: pieceType,
    pawnKind,
  });

  const targets = new Set(
    generateLegalMoves(state)
      .filter((m) => m.from === 'f5')
      .map((m) => m.to),
  );

  // Four squares each way from f5: the Giraffe's shortest move already reaches that far
  const files = ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const ranks = [9, 8, 7, 6, 5, 4, 3, 2, 1];

  return (
    <m.div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" {...BACKDROP}>
      <m.div className="modal-card" onClick={(e) => e.stopPropagation()} {...SHEET}>
        <div className="modal-header">
          <div className="modal-title-group">
            <PieceIcon type={pieceType} color="w" pawnKind={pawnKind} size={48} />
            <div>
              <h3>{pawnLabel ?? info.name}</h3>
              <span className="muted">{info.hist}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish">
            <Icon name="close" />
          </button>
        </div>

        <p className="modal-desc">{info.desc}</p>

        <div className="diagram-grid" aria-label="Yurish sxemasi">
          {ranks.map((r) =>
            files.map((f) => {
              const sq = `${f}${r}`;
              const isCenter = sq === 'f5';
              const isTarget = targets.has(sq);
              const isCaptureHint =
                pieceType === 'P' && r === 6 && (f === 'e' || f === 'g');
              return (
                <div
                  key={sq}
                  className={`diagram-cell ${(f.charCodeAt(0) + r) % 2 === 0 ? 'cell-dark' : 'cell-light'} ${isCenter ? 'center' : ''} ${isTarget ? 'target' : ''} ${isCaptureHint ? 'capture-hint' : ''}`}
                >
                  {isCenter ? (
                    <PieceIcon type={pieceType} color="w" pawnKind={pawnKind} size="88%" />
                  ) : isTarget ? (
                    <span className="dot" />
                  ) : isCaptureHint ? (
                    <span className="cross-dot">×</span>
                  ) : null}
                </div>
              );
            }),
          )}
        </div>
      </m.div>
    </m.div>
  );
};
