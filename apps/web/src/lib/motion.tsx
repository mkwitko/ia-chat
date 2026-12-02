import { LazyMotion, MotionConfig, type Transition } from 'motion/react';
import type { ReactNode } from 'react';

// Motion (motion.dev) for fluid UI motion (owner, 02/12/2026). LazyMotion + the `m` components keep
// the first bundle small (the features load in their own chunk after the first paint); `strict` refuses the heavy `motion.*` components by mistake. "Reduce motion"
// in the system turns transforms off (opacity still fades).

/** The panel's one spring: quick, no bounce, so nothing wobbles. */
export const SPRING: Transition = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 };

const loadFeatures = () => import('./motion-features').then((module) => module.default);

export function MotionProvider({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user" transition={SPRING}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
