"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ArrowLeft,
  Eye,
  Activity,
  Gauge,
  MessageSquare,
  ShieldCheck,
  Zap,
  TrendingDown,
  ChevronRight,
} from "lucide-react";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import type { InterviewSessionReplay, ReplayFrame, BarRaiserRewrite } from "@/types/replay";

export interface TelemetryReplayDebuggerProps {
  replay: InterviewSessionReplay;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function TelemetryReplayDebugger({ replay }: TelemetryReplayDebuggerProps) {
  const totalDuration = Math.max(1, replay.totalDurationSeconds || 180);
  const [currentSecond, setCurrentSecond] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [activeRewriteIndex, setActiveRewriteIndex] = useState<number>(0);

  // Animation frame loop for smooth playback
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentSecond((prev) => {
        if (prev >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return Math.min(totalDuration, prev + 1 * playbackSpeed);
      });
    }, 1000 / playbackSpeed);

    return () => clearInterval(interval);
  }, [isPlaying, playbackSpeed, totalDuration]);

  // Find the active frame closest to currentSecond
  const activeFrame = useMemo<ReplayFrame>(() => {
    const frames = replay.frames || [];
    if (frames.length === 0) {
      return {
        frameId: "default",
        turnIndex: 0,
        timestampMs: 0,
        role: "interviewer",
        spokenTranscript: "Interview session started.",
        telemetry: {
          composureScore: 80,
          eyeContactRatio: 0.85,
          speechWpm: 130,
          jitterScore: 0.1,
          fillerWordsCount: 0,
          composureDip: false,
        },
      };
    }

    const targetMs = currentSecond * 1000;
    // Find the latest frame whose timestampMs <= targetMs
    let best = frames[0];
    for (const f of frames) {
      if (f.timestampMs <= targetMs) {
        best = f;
      } else {
        break;
      }
    }
    return best;
  }, [replay.frames, currentSecond]);

  // Identify all composure dips across frames
  const composureDips = useMemo(() => {
    return (replay.frames || []).filter(
      (f) => f.telemetry && (f.telemetry.composureDip || f.telemetry.composureScore < 55)
    );
  }, [replay.frames]);

  // Timeline SVG Points Calculation
  const timelineSvgData = useMemo(() => {
    const frames = replay.frames || [];
    if (frames.length < 2) {
      return { path: "M 0 50 L 800 50", area: "M 0 50 L 800 50 L 800 100 L 0 100 Z" };
    }

    const svgWidth = 800;
    const svgHeight = 100;
    const padding = 10;
    const usableHeight = svgHeight - padding * 2;

    const points = frames.map((f) => {
      const x = Math.min(svgWidth, Math.max(0, (f.timestampMs / (totalDuration * 1000)) * svgWidth));
      const score = f.telemetry?.composureScore ?? 75;
      // Invert score so 100 is top (padding), 0 is bottom (svgHeight - padding)
      const y = padding + (1 - score / 100) * usableHeight;
      return { x, y, score, frame: f };
    });

    // Generate smooth or polyline path
    const pathD = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const areaD = `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${svgHeight} L ${points[0].x.toFixed(1)} ${svgHeight} Z`;

    return { path: pathD, area: areaD, points };
  }, [replay.frames, totalDuration]);

  // Handle click on the SVG timeline to scrub
  const handleTimelineClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const targetSec = Math.round(ratio * totalDuration);
    setCurrentSecond(targetSec);
  };

  const jumpToSecond = (sec: number) => {
    setCurrentSecond(Math.max(0, Math.min(totalDuration, sec)));
  };

  const activeRewrite: BarRaiserRewrite | undefined = replay.barRaiserRewrites?.[activeRewriteIndex];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans text-zinc-100">
      {/* Top Header & Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Link
              href="/interview"
              className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Practice</span>
            </Link>
            <span className="text-zinc-600 font-mono">/</span>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/25 text-[10px] font-mono uppercase tracking-[0.18em] text-violet-300">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
              <span>Synchronized Post-Interview Telemetry Debugger</span>
            </div>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-codeai-gradient">
            {replay.targetRole} {replay.targetCompany ? `@ ${replay.targetCompany}` : ""}
          </h1>
          <div className="text-xs text-zinc-400 font-mono">
            Session ID: {replay.sessionId} • Recorded {new Date(replay.createdAt).toLocaleDateString()}
          </div>
        </div>

        {/* Global Performance Badges */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="px-3.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Overall Score</div>
            <div className="text-sm font-mono font-bold text-emerald-400 tabular-nums">
              {replay.overallScore}/100
            </div>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Avg Composure</div>
            <div className="text-sm font-mono font-bold text-sky-400 tabular-nums">
              {replay.averageComposure}%
            </div>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Duration</div>
            <div className="text-sm font-mono font-bold text-zinc-200 tabular-nums">
              {formatTime(totalDuration)}
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Multi-Track Timeline Scrubber Bento */}
      <SpotlightBentoCard className="rounded-2xl p-5 md:p-6 space-y-4 border border-white/[0.12] bg-[#050508]/90">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-200 font-semibold">
              Synchronized Delivery & Composure Timeline
            </h2>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 font-semibold hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-zinc-950" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-zinc-950" />
                  <span>Play Replay</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentSecond(0);
              }}
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
              title="Reset Timeline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
              className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 transition-colors cursor-pointer text-[11px]"
            >
              {playbackSpeed}x
            </button>
            <div className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/[0.12] text-zinc-200 tabular-nums text-xs">
              {formatTime(currentSecond)} / {formatTime(totalDuration)}
            </div>
          </div>
        </div>

        {/* SVG Multi-Track Graphic */}
        <div className="relative w-full h-32 rounded-xl bg-zinc-950 border border-white/[0.08] overflow-hidden select-none">
          <svg
            viewBox="0 0 800 100"
            preserveAspectRatio="none"
            onClick={handleTimelineClick}
            className="w-full h-full cursor-pointer"
          >
            <defs>
              <linearGradient id="composureGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.45" />
                <stop offset="60%" stopColor="#6366f1" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Grid Guideline */}
            <line x1="0" y1="50" x2="800" y2="50" stroke="#ffffff10" strokeDasharray="3 3" />
            <line x1="0" y1="20" x2="800" y2="20" stroke="#ffffff08" />
            <line x1="0" y1="80" x2="800" y2="80" stroke="#ffffff08" />

            {/* Area & Stroke for Composure Curve */}
            <path d={timelineSvgData.area} fill="url(#composureGrad)" />
            <path d={timelineSvgData.path} fill="none" stroke="#818cf8" strokeWidth="2.5" />

            {/* Composure Dip Markers (Crimson Diamonds) */}
            {composureDips.map((f) => {
              const x = (f.timestampMs / (totalDuration * 1000)) * 800;
              const y = 10 + (1 - f.telemetry.composureScore / 100) * 80;
              return (
                <g key={f.frameId} className="cursor-pointer">
                  <line x1={x} y1="0" x2={x} y2="100" stroke="#f43f5e" strokeWidth="1" strokeDasharray="2 2" />
                  <circle cx={x} cy={y} r="5" fill="#f43f5e" className="animate-pulse" />
                  <circle cx={x} cy={y} r="8" fill="none" stroke="#f43f5e" strokeWidth="1.5" opacity="0.6" />
                </g>
              );
            })}

            {/* Synchronized Playhead Line */}
            <line
              x1={(currentSecond / totalDuration) * 800}
              y1="0"
              x2={(currentSecond / totalDuration) * 800}
              y2="100"
              stroke="#ffffff"
              strokeWidth="2"
            />
          </svg>

          {/* Time Scrubber Thumb Handle */}
          <div
            className="absolute top-0 bottom-0 pointer-events-none flex flex-col items-center"
            style={{ left: `${(currentSecond / totalDuration) * 100}%` }}
          >
            <div className="w-3 h-3 bg-white rounded-full shadow-[0_0_10px_white] -mt-1 -ml-1.5" />
          </div>
        </div>

        {/* Quick-Jump to Composure Dips Navigation */}
        {composureDips.length > 0 && (
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 flex items-center gap-1 font-semibold">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Jump to Composure Dips:</span>
            </span>
            {composureDips.map((dip, idx) => {
              const sec = Math.round(dip.timestampMs / 1000);
              return (
                <button
                  key={dip.frameId || idx}
                  type="button"
                  onClick={() => jumpToSecond(sec)}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-mono text-[11px] transition-all cursor-pointer flex items-center gap-1"
                >
                  <AlertTriangle className="w-3 h-3 text-rose-400" />
                  <span>{formatTime(sec)}</span>
                  <span className="text-zinc-400">({dip.telemetry.composureScore}%)</span>
                </button>
              );
            })}
          </div>
        )}
      </SpotlightBentoCard>

      {/* Synchronized Moment Inspector & Active Frame Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* LHS: Moment Spoken Transcript & Role Card */}
        <SpotlightBentoCard className="lg:col-span-2 rounded-2xl p-5 space-y-4 border border-white/[0.08] bg-zinc-950/70">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold tracking-wider ${
                  activeFrame.role === "candidate"
                    ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                    : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {activeFrame.role.toUpperCase()} SPEECH
              </span>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                Turn {activeFrame.turnIndex} • {formatTime(Math.round(activeFrame.timestampMs / 1000))}
              </span>
            </div>

            {activeFrame.telemetry?.composureDip && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-mono font-semibold">
                <AlertTriangle className="w-3 h-3 text-rose-400" />
                <span>COMPOSURE DIP DETECTED</span>
              </span>
            )}
          </div>

          <div className="rounded-xl bg-[#050508] border border-white/[0.08] p-4 text-sm leading-relaxed text-zinc-100 font-sans min-h-[110px]">
            {activeFrame.spokenTranscript || "Interviewer and candidate audio synchronizing..."}
          </div>

          {activeFrame.interviewerAction && (
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
              <span className="text-zinc-500 uppercase tracking-wider text-[10px]">Interviewer Node:</span>
              <span className="text-indigo-300">{activeFrame.interviewerAction}</span>
            </div>
          )}
        </SpotlightBentoCard>

        {/* RHS: Synchronized Telemetry Telemetry Gauges */}
        <SpotlightBentoCard className="rounded-2xl p-5 space-y-3.5 border border-white/[0.08] bg-zinc-950/70">
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 font-semibold flex items-center gap-1.5 border-b border-white/[0.08] pb-2">
            <Gauge className="w-3.5 h-3.5 text-sky-400" />
            <span>Instantaneous Telemetry</span>
          </div>

          {/* Composure Score Gauge */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">Composure Score</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  activeFrame.telemetry.composureScore >= 70
                    ? "text-emerald-400"
                    : activeFrame.telemetry.composureScore >= 55
                    ? "text-amber-400"
                    : "text-rose-400"
                }`}
              >
                {activeFrame.telemetry.composureScore}/100
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  activeFrame.telemetry.composureScore >= 70
                    ? "bg-emerald-400"
                    : activeFrame.telemetry.composureScore >= 55
                    ? "bg-amber-400"
                    : "bg-rose-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, activeFrame.telemetry.composureScore))}%` }}
              />
            </div>
          </div>

          {/* Eye Contact Ratio */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-1">
                <Eye className="w-3 h-3 text-zinc-400" />
                <span>Eye Contact Ratio</span>
              </span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {Math.round(activeFrame.telemetry.eyeContactRatio * 100)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-300"
                style={{ width: `${Math.round(activeFrame.telemetry.eyeContactRatio * 100)}%` }}
              />
            </div>
          </div>

          {/* Speech Rate & Fillers */}
          <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-xs">
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05]">
              <div className="text-[10px] text-zinc-400 uppercase">Tempo (WPM)</div>
              <div className="text-sm font-semibold text-zinc-200 mt-0.5 tabular-nums">
                {activeFrame.telemetry.speechWpm} WPM
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05]">
              <div className="text-[10px] text-zinc-400 uppercase">Fillers Count</div>
              <div
                className={`text-sm font-semibold mt-0.5 tabular-nums ${
                  activeFrame.telemetry.fillerWordsCount > 3 ? "text-rose-400" : "text-zinc-200"
                }`}
              >
                {activeFrame.telemetry.fillerWordsCount} words
              </div>
            </div>
          </div>
        </SpotlightBentoCard>
      </div>

      {/* Staff-Level Bar-Raiser Answer Rewrite Section */}
      {replay.barRaiserRewrites && replay.barRaiserRewrites.length > 0 && (
        <SpotlightBentoCard className="rounded-2xl p-5 md:p-6 space-y-4 border border-indigo-500/25 bg-gradient-to-b from-indigo-500/[0.04] to-transparent">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/[0.08] pb-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-300 font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Bar-Raiser Staff-Level Answer Rewrites</span>
              </div>
              <h3 className="text-lg font-bold text-zinc-100">
                Staff-Grade Revisions for Your Weakest Interview Turns
              </h3>
            </div>

            {/* Turn Switcher Tabs */}
            <div className="flex items-center gap-1.5">
              {replay.barRaiserRewrites.map((r, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveRewriteIndex(idx)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                    activeRewriteIndex === idx
                      ? "bg-white text-zinc-950 font-semibold shadow-sm"
                      : "bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400"
                  }`}
                >
                  Turn {r.turnIndex}
                </button>
              ))}
            </div>
          </div>

          {activeRewrite && (
            <div className="space-y-4">
              {/* Question Context */}
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Question Asked:
                </span>
                <div className="text-zinc-200 font-medium">{activeRewrite.questionAsked}</div>
              </div>

              {/* Side-by-Side Candidate vs Bar-Raiser Diff */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                {/* Left: Candidate's Original Answer */}
                <div className="p-4 rounded-xl bg-rose-500/[0.04] border border-rose-500/20 space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] text-rose-300 font-semibold">
                    <span>YOUR ORIGINAL ANSWER</span>
                    {typeof activeRewrite.originalScore === "number" && (
                      <span className="tabular-nums">Score: {activeRewrite.originalScore}/100</span>
                    )}
                  </div>
                  <div className="text-zinc-300 leading-relaxed italic">
                    "{activeRewrite.originalAnswer}"
                  </div>
                </div>

                {/* Right: Staff-Level Bar-Raiser Rewrite */}
                <div className="p-4 rounded-xl bg-emerald-500/[0.05] border border-emerald-500/25 space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>STAFF BAR-RAISER REWRITE</span>
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                      L6 / STAFF LEVEL
                    </span>
                  </div>
                  <div className="text-zinc-100 leading-relaxed font-normal">
                    {activeRewrite.barRaiserAnswer}
                  </div>
                </div>
              </div>

              {/* Why This Wins & Delivery Nudge */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-emerald-400 flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Why This Wins at the Bar-Raiser Debrief</span>
                  </div>
                  <p className="text-zinc-300 leading-relaxed text-[11px]">
                    {activeRewrite.whyThisWins}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-sky-400 flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Delivery Coaching Nudge</span>
                  </div>
                  <p className="text-zinc-300 leading-relaxed text-[11px]">
                    {activeRewrite.deliveryNudge}
                  </p>
                </div>
              </div>
            </div>
          )}
        </SpotlightBentoCard>
      )}
    </div>
  );
}
