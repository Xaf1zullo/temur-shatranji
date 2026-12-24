import React from 'react';

const PATHS = {
  play: 'M4 4h16v16H4zM4 12h16M12 4v16',
  leaderboard: 'M5 20v-7h4v7M10 20V5h4v15M15 20v-10h4v10M3 20h18',
  rules: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.7-4 3.6-6 7.5-6s6.8 2 7.5 6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  back: 'M15 5l-7 7 7 7',
  flip: 'M8 4v15M8 4 4.5 7.5M8 4l3.5 3.5M16 20V5M16 20l-3.5-3.5M16 20l3.5-3.5',
  undo: 'M9 6 4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-3',
  flag: 'M6 21V4M6 5h11l-2.5 4L17 13H6',
  hint: 'M9 18h6M10 21h4M8.5 15c0-2-2.5-3-2.5-6.200a6 6 0 0 1 12 0c0 3.200-2.500 4.200-2.500 6.200z',
  first: 'M18 5l-8 7 8 7M6 5v14',
  previous: 'M15 5l-8 7 8 7',
  following: 'M9 5l8 7-8 7',
  last: 'M6 5l8 7-8 7M18 5v14',
  close: 'M6 6l12 12M18 6 6 18',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

/** Pointed Timurid gateway, marking a citadel square */
export const GateIcon: React.FC = () => (
  <svg viewBox="0 0 20 28" width="62%" aria-hidden="true">
    <path d="M1 27V9L10 1l9 8v18h-4V15c0-2.6-3-4-5-6.5C8 11 5 12.4 5 15v12z" fill="currentColor" />
  </svg>
);
