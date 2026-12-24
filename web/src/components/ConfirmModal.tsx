import React, { useEffect } from 'react';
import * as m from 'motion/react-m';
import { BACKDROP, SHEET } from './modalMotion';

/** A question over the current screen; the buttons that answer it are the children */
export const ConfirmModal: React.FC<{
  title: string;
  text: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, text, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <m.div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      {...BACKDROP}
    >
      <m.div className="modal-card" onClick={(e) => e.stopPropagation()} {...SHEET}>
        <h3>{title}</h3>
        <p className="modal-desc">{text}</p>
        <div className="button-row">{children}</div>
      </m.div>
    </m.div>
  );
};
