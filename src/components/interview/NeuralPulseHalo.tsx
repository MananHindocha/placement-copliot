"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import { Sparkles, BrainCircuit, Activity, AlertTriangle, Lightbulb } from "lucide-react";

export interface NeuralPulseHaloProps {
  activeNode?: string;
  isAgentThinking?: boolean;
  isAgentSpeaking?: boolean;
  isListening?: boolean;
  audioStream?: MediaStream | null;
  className?: string;
  size?: number;
  cinemaMode?: boolean;
}

interface NodeTheme {
  primary: string;
  secondary: string;
  accent: string;
  label: string;
  icon: "brain" | "probe" | "hint" | "debrief";
  spikiness: number;
  speed: number;
}

function getNodeTheme(node?: string): NodeTheme {
  const normalized = (node || "").toLowerCase();

  if (normalized.includes("probe")) {
    return {
      primary: "#f59e0b", // Amber 500
      secondary: "#ef4444", // Rose 500
      accent: "#fde047", // Yellow 300
      label: "PROBING TECHNICAL CLAIM",
      icon: "probe",
      spikiness: 1.8,
      speed: 1.5,
    };
  }

  if (normalized.includes("hint") || normalized.includes("coach")) {
    return {
      primary: "#10b981", // Emerald 500
      secondary: "#06b6d4", // Cyan 500
      accent: "#6ee7b7", // Emerald 300
      label: "COACHING ARCHITECTURAL HINT",
      icon: "hint",
      spikiness: 0.6,
      speed: 0.8,
    };
  }

  if (normalized.includes("finalize") || normalized.includes("debrief")) {
    return {
      primary: "#8b5cf6", // Violet 500
      secondary: "#6366f1", // Indigo 500
      accent: "#c4b5fd", // Violet 300
      label: "SYNTHESIZING FINAL EVALUATION",
      icon: "debrief",
      spikiness: 0.8,
      speed: 0.9,
    };
  }

  // Default: Analyze / Candidate Evaluation
  return {
    primary: "#6366f1", // Indigo 500
    secondary: "#06b6d4", // Cyan 500
    accent: "#a5b4fc", // Indigo 300
    label: "ACTIVE BAR-RAISER EVALUATION",
    icon: "brain",
    spikiness: 1.0,
    speed: 1.0,
  };
}

export default function NeuralPulseHalo({
  activeNode = "evaluateCandidate",
  isAgentThinking = false,
  isAgentSpeaking = false,
  isListening = false,
  audioStream = null,
  className = "",
  size = 180,
  cinemaMode = false,
}: NeuralPulseHaloProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const theme = useMemo(() => getNodeTheme(activeNode), [activeNode]);

  // Connect Web Audio API if audioStream is provided
  useEffect(() => {
    if (!audioStream) {
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        try {
          void audioCtxRef.current.close();
        } catch {
          // ignore
        }
      }
      analyserRef.current = null;
      audioCtxRef.current = null;
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;

      const source = ctx.createMediaStreamSource(audioStream);
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      // AudioContext creation or mic access may be blocked; fallback to simulated oscillation
      analyserRef.current = null;
    }

    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        try {
          void audioCtxRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [audioStream]);

  // 60 FPS Canvas Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let time = 0;
    const dataArray = new Uint8Array(32);

    const render = () => {
      time += 0.02 * theme.speed;

      const dpr = window.devicePixelRatio || 1;
      const displayWidth = size;
      const displayHeight = size;

      if (canvas.width !== displayWidth * dpr || canvas.height !== displayHeight * dpr) {
        canvas.width = displayWidth * dpr;
        canvas.height = displayHeight * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, displayWidth, displayHeight);

      const cx = displayWidth / 2;
      const cy = displayHeight / 2;
      const baseRadius = displayWidth * 0.32;

      // Calculate audio amplitude or synthesize organic oscillation
      let avgEnergy = 0;
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        avgEnergy = sum / (dataArray.length * 255);
      } else {
        // Synthesized breathing wave
        const breath = Math.sin(time * 2.2) * 0.5 + 0.5;
        if (isAgentSpeaking) {
          avgEnergy = 0.35 + Math.sin(time * 6.5) * 0.25 + Math.cos(time * 9.1) * 0.15;
        } else if (isAgentThinking) {
          avgEnergy = 0.25 + Math.sin(time * 4) * 0.15;
        } else if (isListening) {
          avgEnergy = 0.2 + Math.sin(time * 3) * 0.1;
        } else {
          avgEnergy = 0.1 + breath * 0.08;
        }
      }

      // 1. Ambient Glow Backing
      const glowGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, baseRadius * 1.55);
      glowGrad.addColorStop(0, `${theme.primary}20`);
      glowGrad.addColorStop(0.5, `${theme.secondary}12`);
      glowGrad.addColorStop(1, "transparent");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer Rotating Particle Ring
      const numParticles = 18;
      const particleRadius = baseRadius * 1.25 + avgEnergy * 15;
      for (let i = 0; i < numParticles; i++) {
        const angle = (i / numParticles) * Math.PI * 2 + (isAgentThinking ? time * 1.8 : time * 0.5);
        const px = cx + Math.cos(angle) * particleRadius;
        const py = cy + Math.sin(angle) * particleRadius;
        const pSize = 1.2 + Math.sin(time * 3 + i) * 0.8 + avgEnergy * 2;

        ctx.fillStyle = i % 2 === 0 ? theme.primary : theme.secondary;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.8, pSize), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Middle Dynamic Neural Wave Ring (distorted polygon)
      const numPoints = 64;
      ctx.beginPath();
      for (let i = 0; i <= numPoints; i++) {
        const angle = (i / numPoints) * Math.PI * 2;
        // Spikiness based on theme (higher for bluff probes)
        const wave =
          Math.sin(angle * 6 + time * 3) * (6 * theme.spikiness) +
          Math.cos(angle * 12 - time * 2) * (3 * theme.spikiness) * (avgEnergy + 0.4);
        const r = baseRadius + wave + avgEnergy * 18;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.strokeStyle = `${theme.primary}90`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 4. Secondary Counter-Rotating Wave Ring
      ctx.beginPath();
      for (let i = 0; i <= numPoints; i++) {
        const angle = (i / numPoints) * Math.PI * 2;
        const wave =
          Math.cos(angle * 8 - time * 2.5) * (4 * theme.spikiness) +
          Math.sin(angle * 14 + time * 1.8) * 2 * (avgEnergy + 0.3);
        const r = baseRadius * 0.88 + wave + avgEnergy * 12;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.strokeStyle = `${theme.secondary}70`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 5. High-Tech Core Pulse Sphere
      const coreGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.15,
        cy - baseRadius * 0.15,
        0,
        cx,
        cy,
        baseRadius * 0.65
      );
      coreGrad.addColorStop(0, theme.accent);
      coreGrad.addColorStop(0.4, theme.primary);
      coreGrad.addColorStop(0.85, theme.secondary);
      coreGrad.addColorStop(1, "#050508");

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * (0.6 + avgEnergy * 0.18), 0, Math.PI * 2);
      ctx.fill();

      // Core Specular Arc Highlight
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        baseRadius * (0.55 + avgEnergy * 0.18),
        -Math.PI * 0.75,
        -Math.PI * 0.25
      );
      ctx.stroke();

      ctx.restore();

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [theme, isAgentThinking, isAgentSpeaking, isListening, size]);

  return (
    <div
      className={`relative flex flex-col items-center justify-center select-none ${className}`}
      style={{ width: size, height: size + (cinemaMode ? 40 : 32) }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block drop-shadow-[0_0_24px_rgba(99,102,241,0.2)]"
      />

      {/* Floating Tactical Mode Badge */}
      <div
        className={`absolute bottom-0 inset-x-0 flex items-center justify-center pointer-events-none transition-all duration-300`}
      >
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-[0.16em] backdrop-blur-md border shadow-sm"
          style={{
            backgroundColor: `${theme.primary}15`,
            borderColor: `${theme.primary}40`,
            color: theme.accent,
          }}
        >
          {theme.icon === "probe" && <AlertTriangle className="w-2.5 h-2.5 text-amber-400" />}
          {theme.icon === "hint" && <Lightbulb className="w-2.5 h-2.5 text-emerald-400" />}
          {theme.icon === "debrief" && <Activity className="w-2.5 h-2.5 text-violet-400" />}
          {theme.icon === "brain" && <BrainCircuit className="w-2.5 h-2.5 text-indigo-400" />}
          <span className="truncate max-w-[130px] font-semibold">{theme.label}</span>
        </div>
      </div>
    </div>
  );
}
