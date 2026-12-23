import React from 'react';
import type { Color, PawnKind, PieceType } from '@temur/engine';
import { PIECE_ART, type Paint } from './pieceArt';

interface PieceIconProps {
  type: PieceType;
  color: Color;
  pawnKind?: PawnKind;
  restingAtEnd?: boolean;
  /** Pixels, or any CSS length such as "100%" */
  size?: number | string;
}

const PAINT: Record<Color, Paint> = {
  w: {
    fill: '#ffffff',
    shade: '#cbd7e6',
    outline: '#15224a',
    ink: '#15224a',
    accent: '#e0a526',
    skin: '#f3cfa8',
  },
  b: {
    fill: '#3a4a85',
    shade: '#26346a',
    outline: '#0c1433',
    ink: '#ffffff',
    accent: '#f2c14e',
    skin: '#e2b48a',
  },
};

const TOKEN: Record<Color, string> = { w: '#f7e7bd', b: '#8b98cb' };

/** The piece each pawn turns into; a pawn is drawn as a token carrying that piece */
const PAWN_TARGET: Record<PawnKind, PieceType> = {
  PP: 'P',
  PD: 'D',
  PC: 'C',
  PE: 'E',
  PG: 'G',
  PK: 'K',
  PV: 'V',
  PZ: 'Z',
  PT: 'T',
  PN: 'N',
  PRK: 'R',
};

export const PieceIcon: React.FC<PieceIconProps> = ({
  type,
  color,
  pawnKind,
  restingAtEnd,
  size = 28,
}) => {
  const paint = PAINT[color];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ display: 'block', userSelect: 'none', pointerEvents: 'none' }}
    >
      {type === 'P' && pawnKind ? (
        <>
          <circle
            cx="32"
            cy="32"
            r="29"
            fill={TOKEN[color]}
            stroke={restingAtEnd ? '#e0a526' : paint.outline}
            strokeWidth={restingAtEnd ? 6 : 2.6}
          />
          <g transform="translate(10 9.5) scale(0.69)">{PIECE_ART[PAWN_TARGET[pawnKind]](paint)}</g>
        </>
      ) : (
        PIECE_ART[type](paint)
      )}
    </svg>
  );
};
