export const ARCHITECTURAL_EASE = [0.22, 1, 0.36, 1] as const;

export const cardEnter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, ease: ARCHITECTURAL_EASE },
};

export const arcPathDraw = {
  initial: { pathLength: 0, opacity: 0.4 },
  animate: { pathLength: 1, opacity: 1 },
  transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
};
