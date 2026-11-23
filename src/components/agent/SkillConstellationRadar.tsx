"use client";

import React, { useState, useMemo } from "react";
import { ShieldAlert, Sparkles, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { SkillEvidenceItem } from "@/lib/agent/types";

export interface ConstellationSkillPoint {
  name: string;
  claimed: number; // 0 to 1
  verified: number; // 0 to 1
  bluffRisk: boolean;
}

export interface SkillConstellationRadarProps {
  skills?: SkillEvidenceItem[] | ConstellationSkillPoint[];
  className?: string;
}

const DEFAULT_DEMO_SKILLS: ConstellationSkillPoint[] = [
  { name: "Distributed Systems", claimed: 0.9, verified: 0.45, bluffRisk: true },
  { name: "Algorithms & DSA", claimed: 0.85, verified: 0.78, bluffRisk: false },
  { name: "System Design", claimed: 0.88, verified: 0.52, bluffRisk: true },
  { name: "Database Internals", claimed: 0.75, verified: 0.7, bluffRisk: false },
  { name: "Concurrency & Async", claimed: 0.82, verified: 0.42, bluffRisk: true },
  { name: "API & Microservices", claimed: 0.85, verified: 0.8, bluffRisk: false },
];

function levelToNum(lvl?: string): number {
  if (!lvl) return 0.5;
  const upper = lvl.toUpperCase();
  if (upper.includes("HIGH") || upper.includes("ADVANCED")) return 0.88;
  if (upper.includes("MEDIUM") || upper.includes("INTERMEDIATE")) return 0.65;
  if (upper.includes("LOW") || upper.includes("BEGINNER")) return 0.35;
  return 0.2;
}

export function SkillConstellationRadar({
  skills,
  className = "",
}: SkillConstellationRadarProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Normalize incoming skills into ConstellationSkillPoint array
  const radarData = useMemo<ConstellationSkillPoint[]>(() => {
    if (!skills || skills.length === 0) return DEFAULT_DEMO_SKILLS;

    // Check if input is SkillEvidenceItem[]
    if ("skill_name" in (skills[0] as any)) {
      const evidence = skills as SkillEvidenceItem[];
      const mapped = evidence.slice(0, 6).map((item) => {
        const claimed = levelToNum(item.claimed_level);
        let verified = typeof item.mastery_probability === "number"
          ? item.mastery_probability
          : typeof (item as any).bkt_p_known === "number"
          ? (item as any).bkt_p_known
          : levelToNum(item.verified_confidence);
        if (item.verified_confidence === "UNVERIFIED") verified = 0.15;
        const bluffRisk = Boolean(item.bluff_risk || (claimed - verified > 0.25));
        return {
          name: item.skill_name,
          claimed,
          verified,
          bluffRisk,
        };
      });
      return mapped.length >= 3 ? mapped : DEFAULT_DEMO_SKILLS;
    }

    return (skills as ConstellationSkillPoint[]).slice(0, 6);
  }, [skills]);

  // Geometry configuration
  const size = 320;
  const center = size / 2;
  const radius = 105;
  const total = radarData.length;
  const angleStep = (Math.PI * 2) / total;

  // Calculate polygon coordinates
  const getCoordinates = (value: number, index: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = Math.max(0.08, Math.min(1, value)) * radius;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  // Ring levels: 25%, 50%, 75%, 100%
  const ringLevels = [0.25, 0.5, 0.75, 1.0];

  // Path generators
  const claimedPoints = radarData.map((d, i) => getCoordinates(d.claimed, i));
  const verifiedPoints = radarData.map((d, i) => getCoordinates(d.verified, i));

  const claimedPath =
    claimedPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
    " Z";
  const verifiedPath =
    verifiedPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
    " Z";

  const hoveredItem = hoveredIdx !== null ? radarData[hoveredIdx] : null;

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      {/* Header Eyebrow */}
      <div className="w-full flex items-center justify-between pb-2 border-b border-white/[0.06] mb-2">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300 font-semibold">
            Digital Twin Constellation
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">Dual-Polygon BKT Overlay</span>
      </div>

      {/* SVG Radar Canvas */}
      <div className="relative w-full max-w-[340px] aspect-square flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-full overflow-visible"
        >
          <defs>
            {/* Verified Gradient Fill */}
            <linearGradient id="verifiedGlow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.15" />
            </linearGradient>

            {/* Glowing Drop Shadows */}
            <filter id="crimsonGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Concentric Background Grid Rings */}
          {ringLevels.map((lvl) => {
            const ringPoints = Array.from({ length: total }, (_, i) => getCoordinates(lvl, i));
            const ringPath =
              ringPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
              " Z";
            return (
              <path
                key={lvl}
                d={ringPath}
                fill="none"
                stroke="rgba(255, 255, 255, 0.06)"
                strokeWidth={lvl === 1.0 ? "1.5" : "1"}
                strokeDasharray={lvl === 1.0 ? undefined : "2 3"}
              />
            );
          })}

          {/* Radial Spokes */}
          {radarData.map((_, i) => {
            const outer = getCoordinates(1.0, i);
            return (
              <line
                key={i}
                x1={center}
                y1={center}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth="1"
              />
            );
          })}

          {/* POLYGON 1: Resume Claimed Proficiency (Dashed Hollow) */}
          <path
            d={claimedPath}
            fill="rgba(255, 255, 255, 0.02)"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            className="transition-all duration-300"
          />

          {/* POLYGON 2: BKT Verified Mastery (Glowing Solid Gradient) */}
          <path
            d={verifiedPath}
            fill="url(#verifiedGlow)"
            stroke="#818cf8"
            strokeWidth="2"
            className="transition-all duration-300 drop-shadow-[0_0_12px_rgba(129,140,248,0.4)]"
          />

          {/* Vertices & Interactive Hit Targets */}
          {radarData.map((skill, i) => {
            const cPos = claimedPoints[i];
            const vPos = verifiedPoints[i];
            const labelPos = getCoordinates(1.25, i);
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={skill.name}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* Claim node dot */}
                <circle
                  cx={cPos.x}
                  cy={cPos.y}
                  r={isHovered ? 4 : 2.5}
                  fill="#ffffff"
                  fillOpacity="0.4"
                  stroke="#ffffff"
                  strokeWidth="1"
                />

                {/* Verified node dot */}
                <circle
                  cx={vPos.x}
                  cy={vPos.y}
                  r={isHovered ? 5 : 3.5}
                  fill="#818cf8"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />

                {/* Pulsing Crimson Bluff Risk Node */}
                {skill.bluffRisk && (
                  <circle
                    cx={cPos.x}
                    cy={cPos.y}
                    r="6"
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="1.5"
                    filter="url(#crimsonGlow)"
                    className="animate-pulse"
                  />
                )}

                {/* Skill Title Label at Vertex Spoke */}
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={`text-[9px] font-mono tracking-tight transition-colors duration-200 select-none ${
                    isHovered
                      ? "fill-white font-bold"
                      : skill.bluffRisk
                      ? "fill-rose-300/80 font-medium"
                      : "fill-zinc-400"
                  }`}
                >
                  {skill.name.length > 14 ? skill.name.slice(0, 13) + "…" : skill.name}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Floating Telemetry Glass Tooltip */}
        <AnimatePresence>
          {hoveredItem && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 4 }}
              transition={{ duration: 0.15 }}
              className="absolute pointer-events-none z-20 px-3 py-2 rounded-xl bg-zinc-950/95 border border-white/[0.15] shadow-xl backdrop-blur-md space-y-1 text-center"
            >
              <div className="text-[11px] font-bold text-white font-mono">
                {hoveredItem.name}
              </div>
              <div className="flex items-center justify-center gap-3 text-[10px] font-mono">
                <span className="text-zinc-400">
                  Claim: <strong className="text-zinc-200">{Math.round(hoveredItem.claimed * 100)}%</strong>
                </span>
                <span className="text-indigo-400">
                  Verified: <strong className="text-indigo-300">{Math.round(hoveredItem.verified * 100)}%</strong>
                </span>
              </div>
              {hoveredItem.bluffRisk && (
                <div className="inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider text-rose-400 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                  <ShieldAlert className="w-2.5 h-2.5" />
                  <span>Bluff Risk Delta: +{Math.round((hoveredItem.claimed - hoveredItem.verified) * 100)}%</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tactile Legend */}
      <div className="w-full flex items-center justify-between text-[10px] font-mono pt-1 text-zinc-400 border-t border-white/[0.05]">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 border-b border-dashed border-zinc-400" />
          <span>Resume Claim</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-sm bg-indigo-500/80 shadow-[0_0_6px_rgba(129,140,248,0.8)]" />
          <span className="text-indigo-300">BKT Verified</span>
        </div>
        <div className="flex items-center gap-1.5 text-rose-400">
          <span className="w-2 h-2 rounded-full border border-rose-500 animate-pulse bg-rose-500/30" />
          <span>Bluff Delta</span>
        </div>
      </div>
    </div>
  );
}

export default SkillConstellationRadar;
