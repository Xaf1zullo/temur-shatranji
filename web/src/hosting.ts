/**
 * False in the copy hosted as plain files (GitHub Pages): there is no server behind it, so
 * online games, ratings and profiles are left out.
 */
export const hasServer = import.meta.env.VITE_NO_SERVER !== '1';
