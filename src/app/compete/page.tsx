"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Swords,
  Trophy,
  Users,
  Zap,
  Flame,
  ArrowRight,
  Plus,
  Shield,
  Medal,
  Terminal,
  Code2,
  Clock,
  Sparkles,
  ChevronRight,
  Loader2,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  Play,
  X,
} from "lucide-react";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import { getUserProfile, type UserProfile } from "@/lib/services/auth.service";
import { DSA_OA_PROBLEMS } from "@/lib/dsa-oa-questions";
import { SCENARIOS } from "@/lib/code-comprehension/scenarios";
import type { CompeteProfile, CompeteMode } from "@/lib/compete/room-store";

export default function CompeteHubPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CompeteProfile | null>(null);
  const [squad, setSquad] = useState<CompeteProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Join code state
  const [joinCode, setJoinCode] = useState<string>("");
  const [joinError, setJoinError] = useState<string>("");

  // Create room modal state
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [selectedMode, setSelectedMode] = useState<CompeteMode>("AI_DEBUG_SPRINT");
  const [selectedProblemId, setSelectedProblemId] = useState<string>("ledgerflow");
  const [timeLimit, setTimeLimit] = useState<number>(25);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  useEffect(() => {
    async function loadData() {
      try {
        const user = await getUserProfile().catch(() => null);
        const name = user?.fullName || "Candidate";
        const userId = user?.id || "current-student-user";

        const res = await fetch(`/api/compete/profile?userId=${encodeURIComponent(userId)}&name=${encodeURIComponent(name)}`);
        if (res.ok) {
          const data = await res.json();
          setProfile(data.profile);
          setSquad(data.squad || []);
        }
      } catch (e) {
        console.error("Failed to load compete data:", e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 5) {
      setJoinError("Enter a valid 6-character room code.");
      return;
    }
    router.push(`/compete/room/${clean}`);
  };

  const handleCreateRoom = async (modeOverride?: CompeteMode, problemOverride?: string) => {
    try {
      setIsCreating(true);
      const mode = modeOverride || selectedMode;
      const problemId = problemOverride || selectedProblemId;

      let problemTitle = "Algorithm Duel";
      if (mode === "AI_DEBUG_SPRINT") {
        problemTitle = SCENARIOS[problemId]?.title || "LedgerFlow Bugfix Sprint";
      } else {
        const prob = DSA_OA_PROBLEMS.find((p) => p.id === problemId);
        problemTitle = prob?.title || "Two Sum Dual";
      }

      const res = await fetch("/api/compete/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          problemId,
          problemTitle,
          timeLimitMinutes: timeLimit,
          hostUser: {
            userId: profile?.userId || "current-student-user",
            handle: profile?.handle || "you",
            displayName: profile?.displayName || "You",
            elo: profile?.eloRating || 1200,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create room");

      router.push(`/compete/room/${data.room.roomCode}`);
    } catch (err: any) {
      alert(err.message || "Failed to create arena room");
    } finally {
      setIsCreating(false);
    }
  };

  const handle1ClickChallenge = (friend: CompeteProfile) => {
    // Instantly create a 1v1 duel room with LedgerFlow scenario
    handleCreateRoom("AI_DEBUG_SPRINT", "ledgerflow");
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16 animate-fadeIn">
      {/* ─── HEADER ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
              Multiplayer Competitive Matrix
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/[0.04] text-violet-400 border border-white/[0.08] shadow-inner">
              <Swords className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-codeai-gradient">
                Placement Squad Arena
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                Race peers in real time on DSA speed duels and multi-file AI debugging sprints.
              </p>
            </div>
          </div>
        </div>

        {/* Global CTA */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-mono text-xs uppercase tracking-wider font-semibold shadow-[0_0_20px_rgba(139,92,246,0.3)] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Arena Room
          </button>
        </div>
      </div>

      {/* ─── CANDIDATE COMPETITIVE HUD ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Elo Rating Card */}
        <SpotlightBentoCard className="p-5 border-violet-500/20 bg-gradient-to-b from-violet-500/[0.03] to-transparent">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Current Rating
            </span>
            <Trophy className="w-4 h-4 text-violet-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono tracking-tight text-codeai-gradient tabular-nums">
              {profile?.eloRating ?? 1200}
            </span>
            <span className="text-xs font-mono font-semibold text-violet-400 uppercase">
              {profile?.division ?? "Silver I"}
            </span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500 mt-2 block">
            Ranked via standard Elo ($K=32$)
          </span>
        </SpotlightBentoCard>

        {/* W-L-D Record */}
        <SpotlightBentoCard className="p-5 border-white/[0.08]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Combat Record
            </span>
            <Shield className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-bold font-mono tracking-tight text-zinc-200 tabular-nums">
            <span className="text-emerald-400">{profile?.wins ?? 0}W</span> -{" "}
            <span className="text-rose-400">{profile?.losses ?? 0}L</span> -{" "}
            <span className="text-zinc-500">{profile?.draws ?? 0}D</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500 mt-2 block">
            Win Rate:{" "}
            {profile && profile.wins + profile.losses > 0
              ? Math.round((profile.wins / (profile.wins + profile.losses)) * 100)
              : 0}
            %
          </span>
        </SpotlightBentoCard>

        {/* Win Streak */}
        <SpotlightBentoCard className="p-5 border-white/[0.08]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Current Streak
            </span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono tracking-tight text-amber-400 tabular-nums">
              {profile?.streak ?? 0}
            </span>
            <span className="text-xs font-mono uppercase text-zinc-400">Matches</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500 mt-2 block">
            Consecutive victories
          </span>
        </SpotlightBentoCard>

        {/* Quick Join via Code */}
        <SpotlightBentoCard className="p-5 border-white/[0.08]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Join via 6-Char Code
            </span>
            <Zap className="w-4 h-4 text-cyan-400" />
          </div>
          <form onSubmit={handleJoin} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value);
                  setJoinError("");
                }}
                placeholder="e.g. 7K4B9A"
                className="w-full bg-[#050508] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase tracking-widest text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-mono uppercase text-zinc-200 transition-colors cursor-pointer shrink-0"
              >
                Join
              </button>
            </div>
            {joinError && (
              <span className="text-[10px] font-mono text-rose-400 block">{joinError}</span>
            )}
          </form>
        </SpotlightBentoCard>
      </div>

      {/* ─── ARENA MODES BENTO ─────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Arena Battle Disciplines</h2>
            <p className="text-xs text-zinc-400">Choose a game mode to launch or challenge squad members.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Discipline 1: AI Debugging Sprint */}
          <SpotlightBentoCard className="p-6 border-white/[0.08] hover:border-emerald-500/30 transition-all space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                  Featured Challenge
                </span>
                <Clock className="w-4 h-4 text-zinc-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  AI-Assisted Large Codebase Debug Sprint
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Race head-to-head in unfamiliar 18-24 file codebases (LedgerFlow, PulseGate, CronMesh). First to fix all 3 root-cause defects and pass regression tests wins the match.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  18-24 Interconnected Files
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  In-Browser CommonJS Runner
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  Live Opponent Telemetry
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-xs font-mono text-zinc-400">25 min • 8 Tests</span>
              <button
                onClick={() => handleCreateRoom("AI_DEBUG_SPRINT", "ledgerflow")}
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-mono font-bold uppercase text-white transition-all cursor-pointer"
              >
                {isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Launch Sprint Duel
              </button>
            </div>
          </SpotlightBentoCard>

          {/* Discipline 2: DSA Speed Duel */}
          <SpotlightBentoCard className="p-6 border-white/[0.08] hover:border-violet-500/30 transition-all space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-violet-400 px-2 py-0.5 rounded bg-violet-500/10 border border-violet-500/20">
                  Speed Duel
                </span>
                <Code2 className="w-4 h-4 text-zinc-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  DSA Speed Duel (1v1 Algorithm Sprint)
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  High-stakes 1v1 sprint on LeetCode/OA problems. Real-time telemetry exposes test passes and keystroke activity to push your problem-solving velocity under pressure.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  Real-time Test Verification
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  Sub-5min OA Threshold
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] text-zinc-400 border border-white/[0.06]">
                  Competitive Elo Rating
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-xs font-mono text-zinc-400">20 min • 4 Tests</span>
              <button
                onClick={() => handleCreateRoom("DSA_SPEED_DUEL", "two-sum")}
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-mono font-bold uppercase text-white transition-all cursor-pointer"
              >
                {isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Launch Speed Duel
              </button>
            </div>
          </SpotlightBentoCard>
        </div>
      </div>

      {/* ─── PLACEMENT SQUAD LEADERBOARD ────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-400" />
              Placement Squad Leaderboard
            </h2>
            <p className="text-xs text-zinc-400">
              Ranked cohort of known candidates. Challenge any squad member with 1-click.
            </p>
          </div>
        </div>

        <SpotlightBentoCard className="overflow-hidden border-white/[0.08] p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-white/[0.02] border-b border-white/[0.06] text-zinc-400 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Elo Rating</th>
                  <th className="py-3 px-4">Division</th>
                  <th className="py-3 px-4">Record</th>
                  <th className="py-3 px-4">Streak</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {squad.map((member, idx) => {
                  const isCurrent = member.userId === profile?.userId;
                  return (
                    <tr
                      key={member.userId}
                      className={
                        isCurrent
                          ? "bg-violet-500/[0.06] text-white"
                          : "hover:bg-white/[0.02] text-zinc-300"
                      }
                    >
                      <td className="py-3.5 px-4 font-bold text-zinc-400">
                        {idx === 0 ? (
                          <Medal className="w-4 h-4 text-amber-400" />
                        ) : idx === 1 ? (
                          <Medal className="w-4 h-4 text-zinc-300" />
                        ) : idx === 2 ? (
                          <Medal className="w-4 h-4 text-amber-600" />
                        ) : (
                          `#${idx + 1}`
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center font-bold text-[10px] text-zinc-200">
                            {member.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-white tracking-tight block">
                              {member.displayName}
                              {isCurrent && (
                                <span className="ml-2 text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                  You
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] text-zinc-500">@{member.handle}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-violet-400 tabular-nums">
                        {member.eloRating}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-zinc-300">
                          {member.division}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400 tabular-nums">
                        <span className="text-emerald-400 font-semibold">{member.wins}W</span> -{" "}
                        <span className="text-rose-400 font-semibold">{member.losses}L</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
                          <Flame className="w-3.5 h-3.5" />
                          {member.streak}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {!isCurrent && (
                          <button
                            onClick={() => handle1ClickChallenge(member)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] hover:border-violet-500/40 text-[11px] font-mono uppercase text-zinc-200 transition-colors cursor-pointer"
                          >
                            <Swords className="w-3 h-3 text-violet-400" />
                            Challenge
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SpotlightBentoCard>
      </div>

      {/* ─── CREATE ROOM MODAL ─────────────────────────────────────────────────── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#050508]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-zinc-950 border border-white/[0.1] shadow-2xl p-6 space-y-5 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 text-violet-400" />
                <h3 className="text-sm font-bold text-white tracking-tight uppercase font-mono">
                  Create Private Arena Duel
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Selection */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Arena Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode("AI_DEBUG_SPRINT");
                    setSelectedProblemId("ledgerflow");
                  }}
                  className={`p-3 rounded-xl border text-left space-y-1 transition-all cursor-pointer ${
                    selectedMode === "AI_DEBUG_SPRINT"
                      ? "bg-violet-500/[0.08] border-violet-500/40 text-white"
                      : "bg-white/[0.02] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <span className="text-xs font-bold block">AI Debug Sprint</span>
                  <span className="text-[10px] text-zinc-500 block leading-tight">
                    18-24 file codebases
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode("DSA_SPEED_DUEL");
                    setSelectedProblemId("two-sum");
                  }}
                  className={`p-3 rounded-xl border text-left space-y-1 transition-all cursor-pointer ${
                    selectedMode === "DSA_SPEED_DUEL"
                      ? "bg-violet-500/[0.08] border-violet-500/40 text-white"
                      : "bg-white/[0.02] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <span className="text-xs font-bold block">DSA Speed Duel</span>
                  <span className="text-[10px] text-zinc-500 block leading-tight">
                    1v1 Algorithm Sprint
                  </span>
                </button>
              </div>
            </div>

            {/* Problem / Scenario Selection */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                {selectedMode === "AI_DEBUG_SPRINT" ? "Select Codebase Scenario" : "Select DSA Problem"}
              </label>
              {selectedMode === "AI_DEBUG_SPRINT" ? (
                <select
                  value={selectedProblemId}
                  onChange={(e) => setSelectedProblemId(e.target.value)}
                  className="w-full bg-[#050508] border border-white/[0.1] rounded-lg p-2.5 text-xs text-zinc-200 font-mono outline-none focus:border-violet-500"
                >
                  <option value="ledgerflow">LedgerFlow (FinTech Payment Gateway - 19 files)</option>
                  <option value="pulse_gate">PulseGate (Distributed Rate Limiter - 14 files)</option>
                  <option value="cron_mesh">CronMesh (Async DAG Task Queue - 12 files)</option>
                </select>
              ) : (
                <select
                  value={selectedProblemId}
                  onChange={(e) => setSelectedProblemId(e.target.value)}
                  className="w-full bg-[#050508] border border-white/[0.1] rounded-lg p-2.5 text-xs text-zinc-200 font-mono outline-none focus:border-violet-500"
                >
                  <option value="two-sum">Two Sum (Easy)</option>
                  <option value="lru-cache">LRU Cache (Medium)</option>
                  <option value="trap-rain-water">Trapping Rain Water (Hard)</option>
                  <option value="merge-intervals">Merge Intervals (Medium)</option>
                </select>
              )}
            </div>

            {/* Time limit */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Time Limit: {timeLimit} Minutes
              </label>
              <input
                type="range"
                min={10}
                max={45}
                step={5}
                value={timeLimit}
                onChange={(e) => setTimeLimit(Number(e.target.value))}
                className="w-full accent-violet-500 cursor-pointer"
              />
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-xs font-mono text-zinc-400 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleCreateRoom()}
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-mono font-bold uppercase text-white shadow-[0_0_15px_rgba(139,92,246,0.4)] transition-all cursor-pointer"
              >
                {isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Generate Arena Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
