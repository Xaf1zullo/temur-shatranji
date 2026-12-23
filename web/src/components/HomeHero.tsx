import React from 'react';
import * as m from 'motion/react-m';
import type { PieceType } from '@temur/engine';
import { uz } from '../i18n';
import { PieceIcon } from './PieceIcon';

/** Led by the pieces ordinary chess does not have */
const PROCESSION: PieceType[] = ['Z', 'C', 'E', 'K', 'D', 'T', 'N'];

/** Title over one rank of the board, where the pieces step into place once on load */
export const HomeHero: React.FC = () => (
  <header className="hero">
    <h1>{uz.app.title}</h1>
    <p>{uz.app.subtitle}</p>
    <div className="hero-rank" aria-hidden="true">
      {PROCESSION.map((type, i) => (
        <div key={type} className={i % 2 === 0 ? 'cell-dark' : 'cell-light'}>
          <m.div
            initial={{ opacity: 0, y: '-45%' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22, delay: 0.12 + i * 0.06 }}
          >
            <PieceIcon type={type} color={i % 2 === 0 ? 'w' : 'b'} size="100%" />
          </m.div>
        </div>
      ))}
    </div>
  </header>
);
