import React from 'react';
import type { Color, PawnKind, PieceType } from '@temur/engine';

interface PieceIconProps {
  type: PieceType;
  color: Color;
  pawnKind?: PawnKind;
  restingAtEnd?: boolean;
  /** Pixels, or any CSS length such as "100%" */
  size?: number | string;
}

interface Paint {
  fill: string;
  stroke: string;
  detail: string;
}

const PAINT: Record<Color, Paint> = {
  w: { fill: '#ffffff', stroke: '#15224a', detail: '#137f86' },
  b: { fill: '#15224a', stroke: '#15224a', detail: '#f2c14e' },
};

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

function glyph(type: PieceType, { fill, stroke, detail }: Paint): React.ReactNode {
  const body = { fill, stroke, strokeWidth: 1.6, strokeLinejoin: 'round' as const };
  const line = { fill: 'none', stroke: detail, strokeWidth: 2.2, strokeLinecap: 'round' as const };

  switch (type) {
    case 'K':
      return (
        <>
          <path d="M5.2 23 3.4 9.8l7.2 5.6L16 5.6l5.4 9.8 7.2-5.6L26.8 23z" {...body} />
          <rect x="5" y="24.4" width="22" height="4.2" rx="1.4" {...body} />
          <circle cx="16" cy="4.6" r="2.3" fill={detail} stroke={stroke} strokeWidth="1.2" />
          <circle cx="16" cy="19" r="1.9" fill={detail} />
        </>
      );
    case 'PR':
      return (
        <>
          <path d="M8 23 6.4 13.4l5.4 3.4L16 10l4.2 6.8 5.4-3.4L24 23z" {...body} />
          <rect x="7.6" y="24.4" width="16.8" height="3.8" rx="1.3" {...body} />
          <circle cx="16" cy="19.4" r="1.6" fill={detail} />
        </>
      );
    case 'AK':
      return (
        <>
          <path d="M5.2 28.4 3.4 9.8l7.2 5.6L16 5.6l5.4 9.8 7.2-5.6-1.8 18.6z" {...body} />
          <path d="M11.8 28v-5.4c0-2.4 2.6-3.6 4.2-5.4 1.6 1.8 4.2 3 4.2 5.4V28z" fill={detail} />
        </>
      );
    case 'G': // moves diagonally: ×
      return (
        <>
          <path d="M16 3.2 27 7v9c0 6.4-4.6 10.6-11 13C9.6 26.6 5 22.4 5 16V7z" {...body} />
          <path d="m11.6 11 8.8 8.8M20.4 11l-8.8 8.8" {...line} />
        </>
      );
    case 'V': // moves orthogonally: +
      return (
        <>
          <circle cx="16" cy="14" r="10.6" {...body} />
          <rect x="7.6" y="25.2" width="16.8" height="3.6" rx="1.3" {...body} />
          <path d="M16 8.2v11.6M10.2 14h11.6" {...line} />
        </>
      );
    case 'R':
      return (
        <>
          <path
            d="M6.4 28.6v-3.8l2.8-2V13.6L6.4 11V4.2h4.8v3h2.6v-3h4.4v3h2.6v-3h4.8V11l-2.8 2.6v9.2l2.8 2v3.8z"
            {...body}
          />
          <path d="M13.4 22.8v-4c0-1.6 1.6-2.4 2.6-3.6 1 1.2 2.6 2 2.6 3.6v4z" fill={detail} />
        </>
      );
    case 'N':
      return (
        <>
          <path
            d="M9 28.6c0-5 3.8-6.6 4.2-10.4-2 .5-3.2 1.9-5.2 2.5-2 .6-3.9-1.2-3.3-3.2C6 13.4 7.8 9.6 11 7.4l.4-4.2 3.4 2.6c8.8 1.6 11.4 9.6 11.4 22.8z"
            {...body}
          />
          <circle cx="12.2" cy="12" r="1.5" fill={detail} />
          <path d="M19 10.5c2.4 3 3.2 7 3.4 12" {...line} strokeWidth="1.7" />
        </>
      );
    case 'C':
      return (
        <>
          <path
            d="M2.8 9.2c0-2 1.5-3.4 3.6-3.4S10 7.4 10 9.6c0 2.6-.5 5 .7 5.2 1.1.2 1.2-5.6 4.2-5.6s2.7 4.2 4.1 4.2 1.2-4.2 4.2-4.2c3.6 0 6 5.6 6 10.4v9h-3.7v-6.4H14v6.4h-3.7v-7.2c-3.8-1.6-4.7-5-4.5-9.8z"
            {...body}
          />
          <circle cx="6.6" cy="8.8" r="1.1" fill={detail} />
          <path d="M14.5 16.8h9" {...line} strokeWidth="1.9" />
        </>
      );
    case 'E':
      return (
        <>
          <path
            d="M29 27c0 1-.7 1.6-1.6 1.6h-3.6v-5.2h-5.6v5.2h-5.6v-8.2c-1.5-.2-2.6-.8-3.3-1.7v5c0 2.9-1.4 4.7-3.5 4.7-2 0-3.3-1.3-3.3-3.2H4.4c0 .7.3 1.1.9 1.1.7 0 1-.7 1-2.4V13.4c0-5 3.2-8.6 7.7-8.6h5.6c5.6 0 9.4 4 9.4 9.6z"
            {...body}
          />
          <path d="M14.2 9.6c3.4 0 5.2 1.8 5.2 4.4s-1.7 4.3-4 4.3" {...line} strokeWidth="1.9" />
          <circle cx="10.2" cy="11.6" r="1.3" fill={detail} />
        </>
      );
    case 'D':
      return (
        <>
          <path d="M3.2 17.4 16 5.4l12.8 12z" {...body} />
          <rect x="5.6" y="17.4" width="20.8" height="5.6" {...body} />
          <circle cx="10" cy="25" r="3.8" {...body} />
          <circle cx="22" cy="25" r="3.8" {...body} />
          <circle cx="10" cy="25" r="1.3" fill={detail} />
          <circle cx="22" cy="25" r="1.3" fill={detail} />
          <path d="M11.5 14.2h9" {...line} />
        </>
      );
    case 'T':
      return (
        <>
          <path
            d="M16 2.6c.7 3 1.3 4.2 3.3 5.6 4.3 3 6.5 6.8 6.5 12.2H6.2c0-5.4 2.2-9.2 6.5-12.2 2-1.4 2.6-2.6 3.3-5.6z"
            {...body}
          />
          <rect x="4.2" y="20.4" width="23.6" height="4" rx="1.2" {...body} />
          <path d="M8 24.4h16l-1.6 4.4H9.6z" {...body} />
          <path d="M16 11v6" {...line} />
        </>
      );
    case 'Z':
      return (
        <>
          <path
            d="M9 2.4 10.4 4c2.4.4 3.6 1.8 4 4l1.5 8.4c4.2 0 10.7.4 11.3 5v7.2h-3.6v-5.2h-7.4v5.2h-3.8V17.8L10.6 10 5.8 10.9c-1.3.2-2.2-.7-2-1.8.2-1 1-1.5 2.1-2.1L8 5.7z"
            {...body}
          />
          <circle cx="13" cy="12" r="1.1" fill={detail} />
          <circle cx="15" cy="17.8" r="1.2" fill={detail} />
          <circle cx="19.4" cy="19.8" r="1.3" fill={detail} />
          <circle cx="23.8" cy="20.4" r="1.2" fill={detail} />
        </>
      );
    case 'P':
      return (
        <>
          <circle cx="16" cy="9.6" r="5.8" {...body} />
          <path d="M7 28c.4-6.6 3.4-11 9-11s8.6 4.4 9 11z" {...body} />
        </>
      );
  }
}

export const PieceIcon: React.FC<PieceIconProps> = ({
  type,
  color,
  pawnKind,
  restingAtEnd,
  size = 28,
}) => {
  const paint = PAINT[color];
  // One flat colour for the small emblem, with its details cut out in the token's colour
  const emblem: Paint = {
    fill: color === 'w' ? paint.stroke : '#ffffff',
    stroke: color === 'w' ? paint.stroke : '#ffffff',
    detail: paint.fill,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      style={{ display: 'block', userSelect: 'none', pointerEvents: 'none' }}
    >
      {type === 'P' && pawnKind ? (
        <>
          <circle
            cx="16"
            cy="16"
            r="11.6"
            fill={paint.fill}
            stroke={restingAtEnd ? '#e0a526' : paint.stroke}
            strokeWidth={restingAtEnd ? 3 : 1.6}
          />
          <g transform="translate(7.2 7) scale(0.55)">{glyph(PAWN_TARGET[pawnKind], emblem)}</g>
        </>
      ) : (
        glyph(type, paint)
      )}
    </svg>
  );
};
