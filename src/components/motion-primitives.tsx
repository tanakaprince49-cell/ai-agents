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
          x: [0, 48, -22, 0],
          y: [0, -28, 18, 0],
          scale: [1, 1.07, 0.97, 1],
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
          x: [0, -36, 26, 0],
          y: [0, 30, -18, 0],
          scale: [1, 0.95, 1.06, 1],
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
          x: ["-22%", "24%", "-22%"],
          y: [0, -20, 0],
          opacity: [0.35, 0.65, 0.35],
        }}
        transition={{
          duration: 16,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute left-0 top-1/3 h-64 w-[130%] -rotate-6 rounded-full bg-gradient-to-r from-transparent via-sky-200/45 to-transparent blur-3xl"
      />
      <motion.div
        animate={{
          x: ["20%", "-24%", "20%"],
          y: [0, 18, 0],
          opacity: [0.28, 0.55, 0.28],
        }}
        transition={{
          duration: 20,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -left-16 bottom-12 h-56 w-[125%] -rotate-3 rounded-full bg-gradient-to-r from-transparent via-blue-200/40 to-transparent blur-3xl"
      />
    </div>
  );
}

export function CoolBlueWindBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Ambient cool azure base glow */}
      <motion.div
        animate={{
          scale: [1, 1.08, 1],
          opacity: [0.65, 0.9, 0.65],
        }}
        transition={{
          duration: 14,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute left-1/2 top-1/2 h-[680px] w-[960px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-blue-200/45 via-sky-100/50 to-cyan-100/35 blur-3xl"
      />

      {/* Sweeping cool blue wind ribbon 1 */}
      <motion.div
        animate={{
          x: ["-35%", "35%"],
          y: [16, -22, 12],
          opacity: [0.15, 0.72, 0.15],
        }}
        transition={{
          duration: 11,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute -left-1/4 top-[14%] h-44 w-[150%] -rotate-6 rounded-full bg-gradient-to-r from-transparent via-blue-400/25 to-transparent blur-2xl"
      />

      {/* Sweeping cool blue wind ribbon 2 */}
      <motion.div
        animate={{
          x: ["30%", "-30%"],
          y: [-14, 24, -10],
          opacity: [0.2, 0.68, 0.2],
        }}
        transition={{
          duration: 14,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute -left-1/4 top-[42%] h-52 w-[155%] -rotate-3 rounded-full bg-gradient-to-r from-transparent via-sky-400/25 to-transparent blur-3xl"
      />

      {/* Sweeping cool blue wind ribbon 3 */}
      <motion.div
        animate={{
          x: ["-25%", "30%"],
          y: [10, -18, 14],
          opacity: [0.18, 0.62, 0.18],
        }}
        transition={{
          duration: 16,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute -left-1/4 bottom-[10%] h-48 w-[145%] -rotate-6 rounded-full bg-gradient-to-r from-transparent via-cyan-300/30 to-transparent blur-2xl"
      />

      {/* Fine silky wind current streaks */}
      <motion.svg
        viewBox="0 0 1440 500"
        fill="none"
        preserveAspectRatio="none"
        animate={{
          x: ["-6%", "6%", "-6%"],
          y: [-8, 10, -8],
          opacity: [0.35, 0.65, 0.35],
        }}
        transition={{
          duration: 13,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute inset-y-0 -left-[8%] h-full w-[116%]"
      >
        <defs>
          <linearGradient id="wind-stream-a" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0" />
            <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.24" />
            <stop offset="65%" stopColor="#2563EB" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wind-stream-b" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0" />
            <stop offset="50%" stopColor="#60A5FA" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-40 175 C 280 95, 560 250, 920 155 C 1180 85, 1340 165, 1480 130"
          stroke="url(#wind-stream-a)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M-60 285 C 240 345, 580 190, 940 275 C 1190 330, 1350 235, 1500 265"
          stroke="url(#wind-stream-b)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M-20 365 C 320 295, 660 405, 1020 325 C 1240 275, 1370 335, 1490 310"
          stroke="url(#wind-stream-a)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </motion.svg>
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
