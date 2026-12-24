export const BACKDROP = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.16 } };
export const SHEET = {
  initial: { y: 48 },
  animate: { y: 0 },
  exit: { y: 48 },
  transition: { type: 'spring', stiffness: 420, damping: 34 },
} as const;
