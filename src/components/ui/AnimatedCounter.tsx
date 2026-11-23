"use client";

import React, { useEffect, useRef, useState } from "react";
import { useSpring, useTransform, motion, useReducedMotion } from "framer-motion";

export interface AnimatedCounterProps {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function AnimatedCounter({
  value,
  duration = 0.8,
  decimals = 0,
  prefix = "",
  suffix = "",
  className = "",
}: AnimatedCounterProps) {
  const shouldReduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const prevValueRef = useRef(value);

  const spring = useSpring(value, {
    mass: 0.8,
    stiffness: 75,
    damping: 15,
  });

  const display = useTransform(spring, (latest) => {
    if (decimals === 0) {
      return Math.round(latest).toLocaleString();
    }
    return latest.toFixed(decimals);
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) {
      spring.set(value);
      prevValueRef.current = value;
    }
  }, [value, mounted, spring]);

  if (!mounted || shouldReduceMotion) {
    const formatted = decimals === 0 ? Math.round(value).toLocaleString() : value.toFixed(decimals);
    return (
      <span className={`tabular-nums font-mono ${className}`}>
        {prefix}
        {formatted}
        {suffix}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-baseline tabular-nums font-mono ${className}`}>
      {prefix && <span>{prefix}</span>}
      <motion.span>{display}</motion.span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
}

export default AnimatedCounter;
