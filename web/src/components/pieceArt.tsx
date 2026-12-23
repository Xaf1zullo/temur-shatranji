import React from 'react';
import type { PieceType } from '@temur/engine';

/**
 * Piece figures on a 64x64 field, facing left and standing on the ground line y = 59.
 * Each is painted in the same order: body, shadow on the far side, outline, details.
 */
export interface Paint {
  /** Lit side of the figure */
  fill: string;
  /** Far side of the figure */
  shade: string;
  outline: string;
  /** Eyes and thin lines drawn on the figure */
  ink: string;
  accent: string;
  /** Faces of the human figures */
  skin: string;
}

type Draw = (paint: Paint) => React.ReactNode;

const OUTLINE = 2.6;

const Body: React.FC<{ d: string; paint: Paint; shade?: string; fill?: string }> = ({
  d,
  paint,
  shade,
  fill,
}) => (
  <>
    <path d={d} fill={fill ?? paint.fill} />
    {shade && <path d={shade} fill={paint.shade} />}
    <path d={d} fill="none" stroke={paint.outline} strokeWidth={OUTLINE} strokeLinejoin="round" />
  </>
);

/** Turned foot shared by every figure that does not stand on its own legs or wheels */
const Foot: React.FC<{ paint: Paint }> = ({ paint }) => (
  <Body
    paint={paint}
    d="M15 59c-1.4 0-2-.8-2-2 0-4 3-6 7-6.6h24c4 .6 7 2.6 7 6.6 0 1.2-.6 2-2 2z"
    shade="M40 50.4h4c4 .6 7 2.6 7 6.6 0 1.2-.6 2-2 2h-9c2-2.6 2-6 0-8.6z"
  />
);

const line = (stroke: string, width = 2) => ({
  fill: 'none',
  stroke,
  strokeWidth: width,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

const knight: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M19 51c0-10 10-13 11.5-21.5-4 2.7-7.5 2.9-11 5.5-2.7 2-5 3.5-7.5 1.5-2.7-2-2-5 .2-8C15 24 16.5 17 23.5 13l.8-8 6.7 5.2C45 12 51 27 47 51z"
      shade="M31 10.2C45 12 51 27 47 51h-8.5c4-14 2.5-29-7.5-40.8z"
    />
    <path d="M36 14.5c6.5 7 8.5 17 7.5 29M33 19c4.5 6 6 13 5.5 21" {...line(p.accent, 2.2)} />
    <circle cx="24" cy="21.5" r="2" fill={p.ink} />
    <path d="M14.5 32.5l1.7-1.2" {...line(p.ink)} />
    <Foot paint={p} />
  </>
);

const giraffe: Draw = (p) => (
  <>
    <path d="M28.5 11 27 4.5M35 10.5l.8-6.5" {...line(p.outline, 3.4)} />
    <circle cx="26.8" cy="4" r="2.6" fill={p.accent} stroke={p.outline} strokeWidth="1.6" />
    <circle cx="36" cy="3.6" r="2.6" fill={p.accent} stroke={p.outline} strokeWidth="1.6" />
    <Body paint={p} d="M38 13.5c3-3.5 7-4.5 10-3.8-.6 4-4 7-8.6 7.3z" />
    <Body
      paint={p}
      d="M25 51c1.5-9 5-16 5-25.5-4.5 1.7-9.5 2.5-14.5 2.3-3.7-.2-5.5-2.3-5-5.2.5-2.8 3-3.9 6-4.8 4-1.3 6.5-7.3 14-7.8 6.5-.4 10.5 3.5 11 10C42.5 32 46 41 48 51z"
      shade="M37 11.5c2.7 1.6 4.2 4.5 4.5 8.5C42.5 32 46 41 48 51h-7.5C39.5 38 38 26 37 11.5z"
    />
    <g fill={p.accent}>
      <path d="m33 21 4.5-1.5 1.5 4-3.5 2.5-3-1.5z" />
      <path d="m32.5 29.5 4.5-.5 1 4.5-3.5 2-3.2-2z" />
      <path d="m39 29 2.2-1 1 5-2.2 1.2z" />
      <path d="m30 39 4.5-1 2 4.5-3.5 3-4.5-1.5z" />
      <path d="m38.5 38 4-.5 1.5 5-3.5 2-3-2z" />
      <path d="m34.5 47.5 5-.5 1 4h-6.5z" />
    </g>
    <circle cx="27.5" cy="17.5" r="2.1" fill={p.ink} />
    <path d="M13.5 22.5h.4M12.5 26c2 .3 4-.1 5.5-.8" {...line(p.ink, 1.8)} />
    <Foot paint={p} />
  </>
);

const camel: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M16 53C9.5 48 9 40 11 32.5c1-4 1.3-7.5.4-10C7 23.7 3 22.3 3 18.5c0-3 2.8-4.3 6-6.3 1.5-3 4-4.7 7-4.2 4 .6 6 4 5.6 9-.4 5.5-1.6 10-.4 14 1.3 4 4.3 3.5 5.3-1C27.5 24 29 15.5 34 15.5S39.5 25 42 27c2.5 1.5 3.5-7.5 8-7.5C56.5 19.5 61 36 59.5 53z"
      shade="M50 19.5C56.5 19.5 61 36 59.5 53H49c5-9 5.5-22 1-33.5zM34 15.5c5 0 5.5 9.5 8 11.5l-2.5 8c-1.5-7-3-13.5-5.5-19.5z"
    />
    <path d="M30.5 33.5c4 3.5 14 3.5 18.5 0l1.5 11c-6 3.5-16 3.5-21.5 0z" fill={p.accent} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M36 37v7M43 37v7" {...line(p.outline, 1.6)} />
    <path d="M18.5 8.5c1.5-2.5 3.5-3 5-2.5 0 2.5-1.3 4.2-3.2 4.7z" fill={p.shade} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="13.5" cy="13.8" r="1.9" fill={p.ink} />
    <path d="M4.5 19.5c2 .5 4 .2 5.5-.7" {...line(p.ink, 1.7)} />
    <Body paint={p} d="M12 59c-1.3 0-2-.8-2-2 0-3 2-4.5 5-4.5h42c3 0 5 1.5 5 4.5 0 1.2-.7 2-2 2z" shade="M50 52.5h7c3 0 5 1.5 5 4.5 0 1.2-.7 2-2 2H50z" />
  </>
);

const elephant: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M27 52c.5-5-.5-9-3-12-1 8-5 13.5-12 13C4.5 52.5 1.5 46 3.5 39.5c.8-2.5 5.5-2.3 5.5.7 0 2.8.8 4.8 3 4.8 3.3 0 3.5-6 2.5-13C12.5 18 20 7 33.5 7 49 7 58 19 57.5 34c-.2 7.5-2 13-3.5 18z"
      shade="M44 9.5C53 13.5 58 23 57.5 34c-.2 7.5-2 13-3.5 18h-8c5-12 5.5-28-2-42.5z"
    />
    <Body
      paint={p}
      fill={p.shade}
      d="M34 17c8-4.5 18 1 18.5 11.5.4 8-4.5 15-9.5 14.5-4.5-.4-4-6-7-9s-6-4.5-6-9c0-3.5 1.5-6.5 4-8z"
    />
    <path d="M37.5 21c5-2 9.5 1.5 10 7.5" {...line(p.accent, 2.2)} />
    <path d="M27.5 35c.5 6.5-3 11.5-10.5 12.5 4-3 5.5-7 5-12.5z" fill="#fff6dc" stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="22.5" cy="24.5" r="2.1" fill={p.ink} />
    <path d="M10.5 36.5h3.5M9.5 40.5h4" {...line(p.ink, 1.5)} />
    <Foot paint={p} />
  </>
);

const rook: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M17 51l3-24-6-5.5V8h8.5v5.5H28V8h8v5.5h5.5V8H50v13.5L44 27l3 24z"
      shade="M41.5 8H50v13.5L44 27l3 24h-9l-1.5-24 5-5.5z"
    />
    <path d="M14.5 21.5h35M20 27h24" {...line(p.outline, 1.8)} />
    <path d="M27 50V39c0-4 3-5 5-7.5 2 2.5 5 3.5 5 7.5v11z" fill={p.accent} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <Foot paint={p} />
  </>
);

/** Battering ram under its roof */
const warEngine: Draw = (p) => (
  <>
    <Body paint={p} d="M14 27h38v24H14z" shade="M41 27h11v24H41z" />
    <path d="M22 28l-4 22M44 28l4 22" {...line(p.ink, 1.8)} />
    <Body paint={p} d="M12 34.5h47v8H12z" shade="M12 39h47v3.5H12z" />
    <path d="M14.5 32c-7 0-12 2.5-12 6.5s5 6.5 12 6.5z" fill={p.accent} stroke={p.outline} strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M24 34.5v8M40 34.5v8" {...line(p.outline, 1.8)} />
    <Body paint={p} d="M5 28 24 7h18l19 21z" shade="M42 7l19 21H45L35 7z" />
    <path d="M24 7l-6 21M33 7v21M42 7l6 21M14.5 17.5h37" {...line(p.outline, 1.5)} />
    {[18, 48].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy="51" r="8" fill={p.fill} stroke={p.outline} strokeWidth={OUTLINE} />
        <path d={`M${cx} 44v14M${cx - 7} 51h14`} {...line(p.outline, 1.6)} />
        <circle cx={cx} cy="51" r="2.5" fill={p.accent} stroke={p.outline} strokeWidth="1.4" />
      </g>
    ))}
  </>
);

/** Guard in a pointed helmet and mail, with a spear */
const picket: Draw = (p) => (
  <>
    <path d="M52 59V12" {...line(p.outline, 4.6)} />
    <path d="M52 58V14" {...line(p.accent, 2)} />
    <path d="M52 2l4.5 9.5L52 16l-4.5-4.5z" fill={p.fill} stroke={p.outline} strokeWidth="2" strokeLinejoin="round" />
    <Body
      paint={p}
      d="M9 59c0-10 6-14.5 13-16h12c7 1.5 13 6 13 16z"
      shade="M34 43c7 1.5 13 6 13 16h-9c0-6-1-11-4-16z"
    />
    <Body paint={p} fill={p.shade} d="M13.5 26h29v13c0 5-6.5 10-14.5 10s-14.5-5-14.5-10z" />
    <path d="M18.5 27h19v8c0 5-4 8.5-9.5 8.5s-9.5-3.5-9.5-8.5z" fill={p.skin} stroke={p.outline} strokeWidth="1.8" />
    <Body
      paint={p}
      d="M28 3c.8 4 2 5.5 5 7.5C39.5 14.5 43 20 43 27H13c0-7 3.5-12.5 10-16.5 3-2 4.2-3.5 5-7.5z"
      shade="M28 3c.8 4 2 5.5 5 7.5C39.5 14.5 43 20 43 27h-7c0-9-3-16-8-24z"
    />
    <path d="M12 25h32v4.5H12z" fill={p.accent} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M26.3 29.5h3.4v7h-3.4z" fill={p.accent} stroke={p.outline} strokeWidth="1.3" />
    <circle cx="23" cy="33.5" r="1.7" fill="#1b2342" />
    <circle cx="33" cy="33.5" r="1.7" fill="#1b2342" />
    <path d="M24 38.5c2.5-1.8 5.5-1.8 8 0" {...line('#5b3420', 2.4)} />
  </>
);

/** Two crossed sabres over a round shield: the General strikes along the diagonals */
const general: Draw = (p) => (
  <>
    {[1, -1].map((dir) => (
      <g key={dir} transform={dir === 1 ? undefined : 'translate(64 0) scale(-1 1)'}>
        <path d="M13 53 45 19c5-5.5 8-10 9.5-16C59 13 56 21 50 27L18 58z" fill={p.fill} stroke={p.outline} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M11 45.5 23.5 57" {...line(p.outline, 6)} />
        <path d="M11 45.5 23.5 57" {...line(p.accent, 2.8)} />
        <path d="m14.5 54-6 5.5" {...line(p.outline, 6.5)} />
        <path d="m14.5 54-6 5.5" {...line(p.shade, 2.8)} />
      </g>
    ))}
    <circle cx="32" cy="32" r="16" fill={p.fill} />
    <path d="M37 16.9A16 16 0 0 1 32 48c9-5 11-20 5-31.1z" fill={p.shade} />
    <circle cx="32" cy="32" r="16" fill="none" stroke={p.outline} strokeWidth={OUTLINE} />
    <circle cx="32" cy="32" r="11" {...line(p.accent, 2.2)} />
    <circle cx="32" cy="32" r="4.5" fill={p.accent} stroke={p.outline} strokeWidth="1.8" />
  </>
);

/** Bearded counsellor in a turban */
const vizier: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M10 59c0-11 7-16 15-17h14c8 1 15 6 15 17z"
      shade="M39 42c8 1 15 6 15 17h-9c0-6-2-12-6-17z"
    />
    <path d="M28 43 24.5 59M36 43l3.5 16" {...line(p.accent, 2.6)} />
    <path d="M20 24h24v10c0 7-5 12-12 12s-12-5-12-12z" fill={p.skin} stroke={p.outline} strokeWidth="2" />
    <path d="M20 32c2.5 2.5 5 3 8 2.5 2.5-1 5.5-1 8 0 3 .5 5.5 0 8-2.5 1 10-4 21-12 23.5C24 53 19 42 20 32z" fill="#6d4a35" stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M29 38.5h6" {...line(p.skin, 1.8)} />
    <circle cx="26.5" cy="29.5" r="1.8" fill="#1b2342" />
    <circle cx="37.5" cy="29.5" r="1.8" fill="#1b2342" />
    <Body
      paint={p}
      d="M15.5 22C13 13 22 6 32 6s19 7 16.5 16c-1 4-6 5-16.5 5s-15.5-1-16.5-5z"
      shade="M38 7c7.5 2 12.5 8 10.5 15-1 4-6 5-13 5 5.5-5 6-13 2.5-20z"
    />
    <path d="M17 24c9 0 22-6 26-14.5M15.5 17.5c6 .5 14-3 18-11M26 26.7c8-1.5 18-5.5 22-12" {...line(p.outline, 1.6)} />
    <path d="M32 14c-3-4-2-9 1-12 3.5 3 4 8 1 12z" fill={p.accent} stroke={p.outline} strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="32.5" cy="16" r="3.2" fill={p.accent} stroke={p.outline} strokeWidth="1.6" />
  </>
);

const king: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M14 46 6 20.5l13.5 8.5L32 11l12.5 18L58 20.5 50 46z"
      shade="M44.5 29 58 20.5 50 46H39z"
    />
    <circle cx="6" cy="18.5" r="3.6" fill={p.accent} stroke={p.outline} strokeWidth="2" />
    <circle cx="58" cy="18.5" r="3.6" fill={p.accent} stroke={p.outline} strokeWidth="2" />
    <circle cx="32" cy="8" r="5" fill={p.accent} stroke={p.outline} strokeWidth="2.2" />
    <path d="m32 27 5 6.5-5 6.5-5-6.5z" fill={p.accent} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="19.5" cy="37.5" r="2.2" fill={p.accent} />
    <circle cx="44.5" cy="37.5" r="2.2" fill={p.accent} />
    <Body
      paint={p}
      d="M14 46h36c2 0 3 1 3 3v7c0 2-1 3-3 3H14c-2 0-3-1-3-3v-7c0-2 1-3 3-3z"
      shade="M42 46h8c2 0 3 1 3 3v7c0 2-1 3-3 3h-8z"
    />
    <path d="M17 52.5h30" {...line(p.accent, 3)} />
  </>
);

/** Boy in a small crown */
const prince: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M12 59c0-10 6-15 14-16h12c8 1 14 6 14 16z"
      shade="M38 43c8 1 14 6 14 16h-9c0-6-1-11-5-16z"
    />
    <path d="m25 43 7 8 7-8" {...line(p.accent, 2.8)} />
    <path d="M18 22h28v11c0 7.5-6 13-14 13s-14-5.5-14-13z" fill={p.skin} stroke={p.outline} strokeWidth="2.2" />
    <path d="M18 31c-2-7 0-11 3-12h22c3 1 5 5 3 12-3-1-4-4-5-6-6 2-12 2-18 0-1 2-2 5-5 6z" fill="#4a3226" />
    <circle cx="26.5" cy="33" r="2" fill="#1b2342" />
    <circle cx="37.5" cy="33" r="2" fill="#1b2342" />
    <path d="M28.5 39.5c2 1.8 5 1.8 7 0" {...line('#8a4a35', 2)} />
    <Body paint={p} d="m18 23-3-15 9.5 6L32 4l7.5 10L49 8l-3 15z" shade="M39.5 14 49 8l-3 15h-9z" />
    <circle cx="32" cy="16.5" r="2.8" fill={p.accent} stroke={p.outline} strokeWidth="1.4" />
  </>
);

const pawn: Draw = (p) => (
  <>
    <Body
      paint={p}
      d="M18 51c6-5 8-11 8.5-19h11c.5 8 2.5 14 8.5 19z"
      shade="M34 32h3.5c.5 8 2.5 14 8.5 19h-8c-3-6-4-12-4-19z"
    />
    <Body paint={p} d="M21.5 28h21c1.5 0 2.5 1 2.5 2.2s-1 2.3-2.5 2.3h-21c-1.5 0-2.5-1-2.5-2.3S20 28 21.5 28z" />
    <circle cx="32" cy="17" r="11" fill={p.fill} />
    <path d="M36 6.8A11 11 0 0 1 33 28c6-5 7-14 3-21.2z" fill={p.shade} />
    <circle cx="32" cy="17" r="11" fill="none" stroke={p.outline} strokeWidth={OUTLINE} />
    <Foot paint={p} />
  </>
);

/** A pawn that has won the King's crown */
const adventitiousKing: Draw = (p) => (
  <>
    <g transform="translate(0 4)">{pawn(p)}</g>
    <path d="m19 17-4.5-14 10 6.5L32 0l7.5 9.5 10-6.5L45 17z" fill={p.accent} stroke={p.outline} strokeWidth="2.4" strokeLinejoin="round" />
  </>
);

export const PIECE_ART: Record<PieceType, Draw> = {
  K: king,
  PR: prince,
  AK: adventitiousKing,
  G: general,
  V: vizier,
  R: rook,
  N: knight,
  C: camel,
  E: elephant,
  D: warEngine,
  T: picket,
  Z: giraffe,
  P: pawn,
};
