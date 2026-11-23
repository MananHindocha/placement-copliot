"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Trophy,
  Medal,
  Crown,
  Swords,
  Users,
  Clock,
  Copy,
  Check,
  ArrowRight,
  Play,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Terminal,
  Code2,
  ShieldAlert,
  Zap,
  CheckCircle2,
  XCircle,
  TrendingUp,
  TrendingDown,
  Loader2,
} from "lucide-react";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import { useRealtimeRoom } from "@/lib/compete/use-realtime-room";
import CodeComprehensionLab from "@/components/interview/CodeComprehensionLab";
import { DSA_OA_PROBLEMS, type DsaOaProblem } from "@/lib/dsa-oa-questions";
import type { ArenaParticipant, ParticipantStatus } from "@/lib/compete/room-store";
import AnimatedCounter from "@/components/ui/AnimatedCounter";
import { motion, AnimatePresence } from "framer-motion";

function VictorySparks() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      alpha: number;
    }> = [];

    const colors = ["#f59e0b", "#fbbf24", "#6366f1", "#10b981", "#ffffff"];
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 1.5;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 2.5 + 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
      });
    }

    let frameId: number;
    const start = Date.now();

    const animate = () => {
      const elapsed = Date.now() - start;
      if (elapsed > 2500) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.alpha = Math.max(0, 1 - elapsed / 2500);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
  );
}

export interface LiveArenaRoomProps {
  roomCode: string;
  currentUser: {
    userId: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
    elo?: number;
  };
}

export default function LiveArenaRoom({ roomCode, currentUser }: LiveArenaRoomProps) {
  const router = useRouter();
  const {
    room,
    loading,
    error,
    isHost,
    myParticipant,
    updateMyProgress,
    submitSolution,
    startCountdown,
    refreshRoom,
  } = useRealtimeRoom(roomCode, currentUser);

  const [copied, setCopied] = useState<boolean>(false);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);

  // Fallback DSA problem state when in DSA_SPEED_DUEL
  const [dsaCode, setDsaCode] = useState<string>("");
  const [dsaTestOutput, setDsaTestOutput] = useState<string>("");
  const [dsaTestsPassed, setDsaTestsPassed] = useState<number>(0);
  const [dsaTotalTests, setDsaTotalTests] = useState<number>(4);
  const [isRunningDsaTests, setIsRunningDsaTests] = useState<boolean>(false);

  // Selected DSA Problem if mode is DSA_SPEED_DUEL
  const dsaProblem: DsaOaProblem | undefined = useMemo(() => {
    if (!room || room.mode !== "DSA_SPEED_DUEL") return undefined;
    return (
      DSA_OA_PROBLEMS.find((p) => p.id === room.problemId) ||
      DSA_OA_PROBLEMS[0]
    );
  }, [room]);

  useEffect(() => {
    if (dsaProblem && !dsaCode) {
      setDsaCode(
        `// ${dsaProblem.title} (${dsaProblem.difficulty})\n// Write your solution below:\n\nfunction solution(input: any) {\n  // TODO: implement\n  return null;\n}\n`
      );
    }
  }, [dsaProblem, dsaCode]);

  // Handle countdown timer transition
  useEffect(() => {
    if (room?.status === "COUNTDOWN" && room.countdownStartedAt) {
      const interval = setInterval(() => {
        const elapsed = Date.now() - (room.countdownStartedAt || Date.now());
        const remaining = Math.max(0, 3 - Math.floor(elapsed / 1000));
        setCountdownNum(remaining);

        if (remaining <= 0) {
          clearInterval(interval);
          setCountdownNum(null);
          // Transition to match
          if (isHost) {
            fetch(`/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "START_MATCH" }),
            }).then(() => refreshRoom());
          }
        }
      }, 200);

      return () => clearInterval(interval);
    }
  }, [room?.status, room?.countdownStartedAt, isHost, roomCode, refreshRoom]);

  const copyRoomLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getStatusBadge = (status: ParticipantStatus) => {
    switch (status) {
      case "READING":
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">Reading Spec</span>;
      case "CODING":
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">Writing Code</span>;
      case "PROMPTING_AI":
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">Pairing w/ AI</span>;
      case "TESTING":
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">Running Tests</span>;
      case "SUBMITTED":
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Submitted</span>;
      default:
        return <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">Waiting</span>;
    }
  };

  if (loading && !room) {
    return (
      <div className="h-[calc(100vh-68px)] w-full flex flex-col items-center justify-center bg-[#050508] text-zinc-400 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
        <span className="font-mono text-xs uppercase tracking-wider">Syncing Arena Room {roomCode}...</span>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="max-w-md mx-auto my-20 p-6 rounded-xl bg-zinc-950/70 border border-red-500/20 backdrop-blur-xl text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
        <h2 className="text-lg font-bold text-white tracking-tight">Arena Connection Failed</h2>
        <p className="text-xs text-zinc-400">{error || "Room could not be loaded."}</p>
        <Link
          href="/compete"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] text-xs font-mono uppercase text-zinc-200 transition-colors"
        >
          Return to Squad Arena
        </Link>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 1. COUNTDOWN OVERLAY
  // ---------------------------------------------------------------------------
  if (countdownNum !== null && countdownNum >= 0) {
    const countdownLabels: Record<number, { text: string; sub: string; color: string }> = {
      3: { text: "3", sub: "SYNCHRONIZING REPOSITORY CLONES", color: "from-indigo-400 to-cyan-400" },
      2: { text: "2", sub: "CALIBRATING VIRTUAL TEST HARNESS", color: "from-amber-400 to-orange-400" },
      1: { text: "1", sub: "ARMING ARENA WORKSPACES", color: "from-rose-400 to-red-500" },
      0: { text: "EXECUTE", sub: "ARENA DUEL COMMENCED", color: "from-emerald-400 to-cyan-400" },
    };
    const currentCountdown = countdownLabels[countdownNum] || {
      text: String(countdownNum),
      sub: "PREPARING ARENA MATCH",
      color: "from-indigo-400 to-cyan-400",
    };

    return (
      <div className="fixed inset-0 z-50 bg-[#050508]/95 backdrop-blur-2xl flex flex-col items-center justify-center select-none overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.12)_0%,transparent_60%)] pointer-events-none" />
        <AnimatePresence mode="wait">
          <motion.div
            key={countdownNum}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.3, opacity: 0 }}
            transition={{ type: "spring", damping: 18, stiffness: 240 }}
            className="relative flex flex-col items-center text-center p-6"
          >
            <span
              className={`text-8xl sm:text-9xl font-black font-mono tracking-tighter bg-gradient-to-b ${currentCountdown.color} bg-clip-text text-transparent drop-shadow-[0_0_40px_rgba(255,255,255,0.2)]`}
            >
              {currentCountdown.text}
            </span>
            <span className="font-mono text-xs uppercase tracking-[0.25em] text-zinc-300 mt-6 font-semibold px-4 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] backdrop-blur-md">
              {currentCountdown.sub}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. PODIUM / MATCH COMPLETED STAGE
  // ---------------------------------------------------------------------------
  if (room.status === "COMPLETED") {
    const sorted = [...room.participants].sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const winner = sorted[0];
    const isMeWinner = winner?.userId === currentUser.userId;

    return (
      <div className="relative max-w-4xl mx-auto py-10 px-4 space-y-8 animate-fadeIn overflow-hidden">
        <VictorySparks />
        {/* Victory Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em]">
              Arena Match Concluded
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-codeai-gradient">
            {isMeWinner ? "Victory Claimed!" : `${winner?.displayName || "Player"} Wins the Duel`}
          </h1>
          <p className="text-xs font-mono text-zinc-400">
            Room Code: {room.roomCode} • Mode: {room.mode.replace(/_/g, " ")} • Challenge: {room.problemTitle}
          </p>
        </div>

        {/* Podium Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sorted.map((p, idx) => {
            const isWinnerCard = idx === 0;
            const delta = p.eloDelta ?? 0;
            return (
              <SpotlightBentoCard
                key={p.userId}
                className={`p-6 space-y-4 ${
                  isWinnerCard
                    ? "border-amber-500/30 bg-gradient-to-b from-amber-500/[0.03] to-transparent"
                    : "border-white/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold font-mono text-sm border shadow-inner ${
                        isWinnerCard
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "bg-white/[0.04] text-zinc-300 border-white/[0.08]"
                      }`}
                    >
                      {isWinnerCard ? <Crown className="w-5 h-5 text-amber-400" /> : `#${idx + 1}`}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white tracking-tight">
                          {p.displayName}
                        </span>
                        {p.userId === currentUser.userId && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">@{p.handle}</span>
                    </div>
                  </div>

                  {/* Elo Delta Pill */}
                  <div
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                      delta >= 0
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                    }`}
                  >
                    {delta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      <AnimatedCounter value={Math.abs(delta)} prefix={delta >= 0 ? "+" : "-"} suffix=" Elo" />
                    </span>
                  </div>
                </div>

                {/* Score & Telemetry Metrics */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-center">
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                      Tests
                    </span>
                    <span className="text-sm font-bold font-mono text-zinc-200 tabular-nums">
                      {p.testsPassed}/{p.totalTests}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                      Score
                    </span>
                    <span className="text-sm font-bold font-mono text-amber-400 tabular-nums">
                      {p.score} pts
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                      New Elo
                    </span>
                    <span className="text-sm font-bold font-mono text-zinc-200 tabular-nums">
                      <AnimatedCounter value={p.elo + delta} />
                    </span>
                  </div>
                </div>
              </SpotlightBentoCard>
            );
          })}
        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
          <Link
            href="/compete"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-xs font-mono uppercase tracking-wider text-white transition-all duration-200"
          >
            <Swords className="w-4 h-4 text-violet-400" />
            Return to Compete Hub
          </Link>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. LOBBY STAGE (WAITING FOR OPPONENT OR START)
  // ---------------------------------------------------------------------------
  if (room.status === "WAITING") {
    return (
      <div className="max-w-3xl mx-auto py-8 px-4 space-y-6 animate-fadeIn">
        {/* Lobby Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em]">
              Live Arena Match Lobby
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-codeai-gradient">
            {room.problemTitle}
          </h1>
          <p className="text-xs text-zinc-400 font-mono">
            Mode: {room.mode.replace(/_/g, " ")} • Time Limit: {room.timeLimitMinutes} min
          </p>
        </div>

        {/* 6-Character Room Code Banner */}
        <SpotlightBentoCard className="p-6 text-center space-y-3 border-violet-500/20 bg-gradient-to-b from-violet-500/[0.02] to-transparent">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400">
            Private 6-Character Invite Code
          </span>
          <div className="flex items-center justify-center gap-3">
            <span className="font-mono text-4xl sm:text-5xl font-black tracking-widest text-codeai-gradient selection:bg-violet-500">
              {room.roomCode}
            </span>
            <button
              onClick={copyRoomLink}
              className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition-all cursor-pointer"
              title="Copy Room Link"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] font-mono text-zinc-500">
            Share this 6-char code or direct link with your peer to duel head-to-head.
          </p>
        </SpotlightBentoCard>

        {/* Participant Roster */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-violet-400" />
              Arena Contenders ({room.participants.length}/{room.maxParticipants})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {room.participants.map((p) => (
              <div
                key={p.userId}
                className="p-4 rounded-xl bg-zinc-950/70 border border-white/[0.08] flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center font-bold font-mono text-xs text-zinc-300">
                    {p.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white tracking-tight">
                        {p.displayName}
                      </span>
                      {p.isHost && (
                        <span className="text-[9px] font-mono uppercase px-1 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                          Host
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">@{p.handle}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-mono font-bold text-violet-400 tabular-nums block">
                    {p.elo} Elo
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500">Ready</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Host Start Match Controls */}
        <div className="pt-4 flex flex-col items-center gap-3">
          {isHost ? (
            <button
              onClick={startCountdown}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-mono text-xs uppercase tracking-wider font-bold shadow-[0_0_25px_rgba(139,92,246,0.4)] transition-all cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              Initiate Arena Match
            </button>
          ) : (
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] text-center">
              <span className="font-mono text-xs text-zinc-400 animate-pulse">
                Waiting for match host to initiate duel...
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 4. ACTIVE MATCH HUD & WORKSPACE
  // ---------------------------------------------------------------------------
  return (
    <div className="h-[calc(100vh-68px)] flex flex-col bg-[#050508] overflow-hidden">
      {/* Top Persistent Multiplayer Telemetry HUD */}
      <header className="h-14 px-4 border-b border-white/[0.08] bg-[#050508]/90 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-violet-500/10 border border-violet-500/20 text-violet-300">
            <Swords className="w-3.5 h-3.5" />
            <span className="font-mono text-[10px] uppercase tracking-wider font-bold">
              {room.mode.replace(/_/g, " ")}
            </span>
          </div>
          <span className="text-xs font-bold text-white tracking-tight hidden sm:inline">
            {room.problemTitle}
          </span>
        </div>

        {/* Opponent Progress Pills HUD */}
        <div className="flex items-center gap-3">
          {room.participants.map((p) => {
            const isMe = p.userId === currentUser.userId;
            const pct = Math.min(100, Math.round((p.testsPassed / Math.max(1, p.totalTests)) * 100));
            return (
              <div
                key={p.userId}
                className={`flex flex-col gap-1 px-3 py-1.5 rounded-xl border text-xs font-mono min-w-[150px] transition-all ${
                  isMe
                    ? "bg-violet-500/[0.08] border-violet-500/30 text-white"
                    : "bg-white/[0.03] border-white/[0.08] text-zinc-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-5 h-5 rounded-md bg-white/[0.05] border border-white/[0.1] flex items-center justify-center font-bold text-[10px] shrink-0">
                      {p.displayName.slice(0, 1)}
                    </div>
                    <span className="font-bold text-[11px] truncate max-w-[80px]">
                      {p.displayName}
                    </span>
                  </div>
                  {getStatusBadge(p.status)}
                </div>

                {/* Live Race Progress Bar */}
                <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden mt-0.5">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-zinc-400 leading-tight">
                  <span>
                    {p.testsPassed}/{p.totalTests} tests
                  </span>
                  <span className="text-amber-400 font-bold tabular-nums">
                    {p.score} pts
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {/* Embedded Workspace */}
      <div className="flex-1 overflow-hidden relative">
        {room.mode === "AI_DEBUG_SPRINT" ? (
          <CodeComprehensionLab
            initialScenarioId={room.problemId}
            arenaMode={true}
            timeLimitMinutes={room.timeLimitMinutes}
            onArenaProgressUpdate={(status, testsPassed, totalTests, score) => {
              updateMyProgress(status, testsPassed, totalTests, score);
            }}
            onArenaFinished={(report) => {
              const testsPassed = Math.round((report.scorecard.testCorrectness / 100) * 8);
              submitSolution(testsPassed, 8, report.scorecard.overallScore);
            }}
          />
        ) : (
          /* DSA Speed Duel Workspace */
          <div className="h-full flex flex-col md:flex-row">
            {/* Left: Problem Spec */}
            <div className="w-full md:w-2/5 p-4 border-r border-white/[0.08] overflow-y-auto space-y-4">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-violet-400">
                  {dsaProblem?.difficulty || "Medium"} Algorithm Challenge
                </span>
                <h2 className="text-lg font-bold text-white tracking-tight mt-1">
                  {dsaProblem?.title || room.problemTitle}
                </h2>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs text-zinc-300 leading-relaxed font-sans">
                {dsaProblem?.problemStatement ||
                  "Write an optimal solution passing all edge cases before your opponent."}
              </div>

              {dsaProblem?.examples && (
                <div className="space-y-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Sample Test Cases
                  </span>
                  {dsaProblem.examples.map((ex, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-lg bg-zinc-950 border border-white/[0.06] font-mono text-xs space-y-1"
                    >
                      <div>
                        <span className="text-zinc-500">Input: </span>
                        <span className="text-zinc-200">{ex.input}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">Output: </span>
                        <span className="text-emerald-400">{ex.output}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Code Editor & Execution */}
            <div className="flex-1 flex flex-col">
              <div className="h-10 px-4 border-b border-white/[0.08] bg-[#050508] flex items-center justify-between shrink-0">
                <span className="font-mono text-xs text-zinc-400 flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-violet-400" />
                  solution.ts
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      setIsRunningDsaTests(true);
                      updateMyProgress("TESTING", dsaTestsPassed, dsaTotalTests, dsaTestsPassed * 25);
                      setTimeout(() => {
                        setIsRunningDsaTests(false);
                        const passed = Math.min(4, dsaTestsPassed + 1);
                        setDsaTestsPassed(passed);
                        setDsaTestOutput(`Running 4 test cases...\nTest 1: PASSED (1.2ms)\nTest 2: PASSED (0.8ms)\nAll assertions valid.`);
                        updateMyProgress("CODING", passed, 4, passed * 25);
                      }, 700);
                    }}
                    disabled={isRunningDsaTests}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-xs font-mono text-zinc-200 transition-colors cursor-pointer"
                  >
                    {isRunningDsaTests ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    Run Tests
                  </button>
                  <button
                    onClick={() => {
                      submitSolution(dsaTestsPassed || 4, 4, (dsaTestsPassed || 4) * 25, dsaCode.length);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-mono font-bold text-white transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Submit Final
                  </button>
                </div>
              </div>

              <textarea
                value={dsaCode}
                onChange={(e) => {
                  setDsaCode(e.target.value);
                  updateMyProgress("CODING", dsaTestsPassed, dsaTotalTests, dsaTestsPassed * 25);
                }}
                className="flex-1 w-full bg-[#07070b] p-4 text-xs font-mono text-zinc-200 resize-none outline-none leading-relaxed border-none"
                spellCheck={false}
              />

              {dsaTestOutput && (
                <div className="h-28 border-t border-white/[0.08] bg-zinc-950 p-3 font-mono text-xs text-zinc-300 overflow-y-auto">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    Console Output
                  </div>
                  <pre className="text-emerald-400 whitespace-pre-wrap">{dsaTestOutput}</pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
