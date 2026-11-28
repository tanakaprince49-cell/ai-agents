"use client";

import { AnimatePresence, MotionConfig, motion, useSpring, useTransform } from "motion/react";
import { useEffect, type ReactNode } from "react";

export const EASE_LIQUID = [0.16, 1, 0.3, 1] as const;

export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function LiquidOrbBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <motion.div
        animate={{
          x: [0, 36, -18, 0],
          y: [0, -24, 18, 0],
          scale: [1, 1.06, 0.97, 1],
        }}
        transition={{
          duration: 18,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full bg-gradient-to-br from-blue-200/55 via-sky-100/40 to-transparent blur-3xl"
      />
      <motion.div
        animate={{
          x: [0, -32, 22, 0],
          y: [0, 28, -16, 0],
          scale: [1, 0.95, 1.05, 1],
        }}
        transition={{
          duration: 22,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -right-24 top-1/4 h-[560px] w-[560px] rounded-full bg-gradient-to-bl from-blue-300/40 via-cyan-100/35 to-transparent blur-3xl"
      />
      <motion.div
        animate={{
          x: [0, 20, -24, 0],
          y: [0, -18, 22, 0],
        }}
        transition={{
          duration: 26,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -bottom-32 left-1/3 h-[460px] w-[460px] rounded-full bg-gradient-to-tr from-sky-200/45 via-blue-100/30 to-transparent blur-3xl"
      />
    </div>
  );
}

export function GlassFadeIn({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay, ease: EASE_LIQUID }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function GlassCardMotion({
  children,
  delay = 0,
  className = "",
  hover = true,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  hover?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay, ease: EASE_LIQUID }}
      whileHover={
        hover
          ? {
              y: -2,
              transition: { duration: 0.18, ease: EASE_LIQUID },
            }
          : undefined
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.055,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.36, ease: EASE_LIQUID },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const spring = useSpring(0, { stiffness: 110, damping: 20, mass: 0.8 });
  const display = useTransform(spring, (v) => `${v.toFixed(decimals)}${suffix}`);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className="tabular-nums">{display}</motion.span>;
}

export function AnimatedBar({
  pct,
  colorClass,
}: {
  pct: number;
  colorClass: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <motion.div
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.65, ease: EASE_LIQUID }}
      style={{ width: `${clamped}%`, transformOrigin: "left" }}
      className={`h-full rounded-full ${colorClass}`}
    />
  );
}

export function ExpandablePanel({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: EASE_LIQUID }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
