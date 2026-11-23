"use client";

import React, { useRef, useCallback } from "react";
import { clsx } from "clsx";

export interface SpotlightBentoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  withTopShimmer?: boolean;
  activeBeam?: boolean;
  beamVariant?: "indigo" | "amber" | "emerald";
}

/**
 * High-craft cursor-tracking Bento Card
 * Mutates CSS variables `--mouse-x` and `--mouse-y` directly on DOM node
 * providing dual-layer specular illumination with 0 React re-renders.
 */
export function SpotlightBentoCard({
  children,
  className,
  withTopShimmer = true,
  activeBeam = false,
  beamVariant = "indigo",
  onMouseMove,
  ...rest
}: SpotlightBentoCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (cardRef.current) {
        const rect = cardRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        cardRef.current.style.setProperty("--mouse-x", `${x}px`);
        cardRef.current.style.setProperty("--mouse-y", `${y}px`);
      }
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={clsx(
        "codeai-bento-card",
        withTopShimmer && "codeai-shimmer-top",
        activeBeam && (
          beamVariant === "amber"
            ? "codeai-border-beam codeai-border-beam-amber"
            : beamVariant === "emerald"
            ? "codeai-border-beam codeai-border-beam-emerald"
            : "codeai-border-beam"
        ),
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export default SpotlightBentoCard;
