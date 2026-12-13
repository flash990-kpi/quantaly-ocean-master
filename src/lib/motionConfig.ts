import type { Transition, Variants } from 'framer-motion';

/**
 * Obsidian Precision Motion Physics (Quantaly v3.1)
 * Calibrated Apple-like spring & easing curves without playful overshoot.
 * Always pair with `useReducedMotion()` in client components.
 */
export const OBSIDIAN_SPRING = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
  mass: 0.9,
};

export const OBSIDIAN_EASE = [0.22, 1, 0.36, 1] as const;

export const OBSIDIAN_TRANSITION: Transition = {
  duration: 0.42,
  ease: OBSIDIAN_EASE,
};

export const OBSIDIAN_FAST_TRANSITION: Transition = {
  duration: 0.2,
  ease: OBSIDIAN_EASE,
};

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: OBSIDIAN_TRANSITION,
  },
};
