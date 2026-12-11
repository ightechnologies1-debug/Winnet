'use client';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import type { ReactNode } from 'react';

const ease = [0.16, 1, 0.3, 1] as const;

/** Hero load sequence: children rise in one after another, once, on page load. */
export function Sequence({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  const v: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: delay } } };
  return <motion.div className={className} variants={v} initial={reduce ? false : 'hidden'} animate="show">{children}</motion.div>;
}
export function SequenceItem({ children, className }: { children: ReactNode; className?: string }) {
  const v: Variants = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease } } };
  return <motion.div className={className} variants={v}>{children}</motion.div>;
}

/** Grid whose cards rise in with a short stagger the first time it scrolls into view. */
export function StaggerGrid({ children, className }: { children: ReactNode[] | ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const items = Array.isArray(children) ? children : [children];
  return (
    <motion.div className={className} initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true, margin: '-60px' }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}>
      {items.map((c, i) => (
        <motion.div key={i} className="h-full" variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease } } }}>{c}</motion.div>
      ))}
    </motion.div>
  );
}

/** Card that pops in, used for the featured jackpot panel. */
export function PopIn({ children, className, delay = 0.25 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.7, delay, ease }}>
      {children}
    </motion.div>
  );
}

/** Lottery balls drop in one at a time, like a live draw. */
export function DrawnBalls({ children, className, delay = 0.6 }: { children: ReactNode[]; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      {children.map((c, i) => (
        <motion.span key={i} className="inline-flex"
          initial={reduce ? false : { opacity: 0, y: -24, scale: 0.6 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 380, damping: 18, delay: delay + i * 0.12 }}>
          {c}
        </motion.span>
      ))}
    </div>
  );
}
