"use client";

import React, { type ReactNode } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { clsx } from "clsx";

export interface PageStageProps {
  children: ReactNode;
  className?: string;
}

/**
 * High-craft page entrance stage with subtle blur-to-sharp transform
 */
export function PageStage({ children, className = "" }: PageStageProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -6, filter: "blur(2px)" }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGridProps {
  children: ReactNode;
  className?: string;
  delayChildren?: number;
  staggerDelta?: number;
}

export function StaggerGrid({
  children,
  className = "",
  delayChildren = 0.05,
  staggerDelta = 0.045,
}: StaggerGridProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 0 },
        visible: {
          opacity: 1,
          transition: {
            delayChildren,
            staggerChildren: staggerDelta,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function StaggerItem({ children, className = "" }: StaggerItemProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12, filter: "blur(3px)" },
        visible: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface MagneticButtonProps extends HTMLMotionProps<"button"> {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function MagneticButton({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}: MagneticButtonProps) {
  const baseStyles =
    "relative inline-flex items-center justify-center font-medium transition-all select-none cursor-pointer focus:outline-none overflow-hidden";

  const sizeStyles = {
    sm: "px-3 py-1.5 rounded-lg text-xs gap-1.5",
    md: "px-4 py-2 rounded-xl text-xs gap-2 font-semibold",
    lg: "px-5 py-2.5 rounded-xl text-sm gap-2.5 font-semibold",
  }[size];

  const variantStyles = {
    primary:
      "bg-white hover:bg-zinc-200 text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.5),0_0_12px_rgba(255,255,255,0.1)] border border-white/20",
    secondary:
      "bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 hover:text-white border border-white/[0.08] hover:border-white/[0.18]",
    ghost: "bg-transparent hover:bg-white/[0.05] text-zinc-400 hover:text-zinc-100",
    danger:
      "bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30",
  }[variant];

  return (
    <motion.button
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className={clsx(baseStyles, sizeStyles, variantStyles, className)}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
