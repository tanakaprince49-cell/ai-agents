"use client";

import { motion } from "motion/react";

/**
 * Decorative animated backdrop — pure eye candy (aria-hidden, behind all
 * content). Lives in its own module so consumers can lazy-load it with
 * next/dynamic ssr:false and keep its animation code off the critical path.
 */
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
