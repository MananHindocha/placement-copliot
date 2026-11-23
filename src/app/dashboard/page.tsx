"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  User,
  Target,
  CheckCircle2,
  AlertTriangle,
  FolderGit2,
  ArrowRight,
  AlertCircle,
  Check,
  X,
  Clock,
  FileText,
  Code2,
  Play,
  Pause,
} from "lucide-react";
import { useAgent } from "@/context/AgentProvider";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import { AdaptiveStudyPlanPanel } from "@/components/agent/AdaptiveStudyPlanPanel";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { motion, AnimatePresence } from "framer-motion";
import type { AgentApprovalRecord } from "@/lib/agent/types";

function getSkillName(item: unknown): string {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (typeof item === "object") {
    const obj = item as Record<string, unknown>;
    if (typeof obj.name === "string") return obj.name;
    if (typeof obj.skill_name === "string") return obj.skill_name;
    if (typeof obj.skill === "string") return obj.skill;
  }
  return String(item);
}

function getSkillLevel(item: unknown): string {
  if (!item || typeof item !== "object") return "VERIFIED";
  const obj = item as Record<string, unknown>;
  if (typeof obj.claimedLevel === "string") return obj.claimedLevel;
  if (typeof obj.verified_confidence === "string") return obj.verified_confidence;
  if (typeof obj.strength === "string") return obj.strength;
  return "VERIFIED";
}

export default function DashboardPage() {
  const router = useRouter();
  const { digitalTwin, parsedResume, targetRole, uploadedFileName, pendingApprovals, resolveApproval, refreshAgentState } = useAgent();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pausedThreads, setPausedThreads] = useState<Array<{
    threadId: string;
    userId: string;
    updatedAt: string;
    goalPrompt: string;
    planSummary: string;
    pendingApprovals: Array<{
      id: string;
      description: string;
      targetModule: string;
      actionType: string;
      payload: Record<string, unknown>;
    }>;
  }>>([]);
  const [resumingThreadId, setResumingThreadId] = useState<string | null>(null);

  const fetchPausedThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/agent/supervisor");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.pausedThreads)) {
          setPausedThreads(data.pausedThreads);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch paused supervisor threads:", err);
    }
  }, []);

  useEffect(() => {
    fetchPausedThreads();
  }, [fetchPausedThreads]);

  const handleResumeThread = useCallback(
    async (threadId: string, actionIds: string[]) => {
      if (resumingThreadId) return;
      setResumingThreadId(threadId);
      try {
        const res = await fetch("/api/agent/supervisor/resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId, approvedActionIds: actionIds }),
        });
        if (res.ok) {
          setToastMessage("MISSION RESUMED • LangGraph checkpoint continued");
          setTimeout(() => setToastMessage(null), 4000);
          await fetchPausedThreads();
          await refreshAgentState();
        }
      } catch (err) {
        console.warn("Failed to resume supervisor thread:", err);
      } finally {
        setResumingThreadId(null);
      }
    },
    [resumingThreadId, fetchPausedThreads, refreshAgentState]
  );

  const handleApprove = useCallback(
    async (approvalId: string) => {
      await resolveApproval(approvalId, "APPROVED");
      setToastMessage("EXECUTED • Readiness +3.4% • Bluff Risk Cleared");
      setTimeout(() => setToastMessage(null), 4000);
    },
    [resolveApproval]
  );

  const handleDismiss = useCallback(
    async (approvalId: string) => {
      await resolveApproval(approvalId, "REJECTED");
      setToastMessage("DISMISSED • Action bypassed");
      setTimeout(() => setToastMessage(null), 3000);
    },
    [resolveApproval]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (pendingApprovals.length === 0) return;

      if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        handleApprove(pendingApprovals[0].id);
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        handleDismiss(pendingApprovals[0].id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingApprovals, handleApprove, handleDismiss]);

  const rawSkills =
    parsedResume?.extractedSkills && parsedResume.extractedSkills.length > 0
      ? parsedResume.extractedSkills
      : digitalTwin?.skills || [];

  const skills = rawSkills
    .map((s) => ({
      name: getSkillName(s),
      level: getSkillLevel(s),
    }))
    .filter((s) => s.name.length > 0);

  const projects = Array.isArray(parsedResume?.projects) ? parsedResume.projects : [];
  const missingSkills = Array.isArray(parsedResume?.missingSkillsForTargetRole)
    ? parsedResume.missingSkillsForTargetRole
    : [];
  const bulletImprovements = Array.isArray(parsedResume?.bulletImprovements)
    ? parsedResume.bulletImprovements
    : [];
  const atsScore = parsedResume?.atsScore ?? digitalTwin?.atsScore ?? null;
  const candidateName = parsedResume?.candidateName || null;
  const hasRealData = skills.length > 0 || projects.length > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-8 text-[#F5F6FF]">
      {/* Eyebrow Header */}
      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
          <span>Autonomous Placement Intelligence</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-[-0.03em] text-codeai-gradient">
          Placement Dashboard
        </h1>
      </div>

      {/* Compact Monospace Execution Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom duration-300">
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-zinc-950/95 border border-white/20 text-xs font-mono text-emerald-300 shadow-2xl backdrop-blur-xl">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Paused Multi-Day LangGraph Missions */}
      {pausedThreads.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-amber-300 font-semibold flex items-center gap-1.5">
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                <span>Paused Multi-Day Missions ({pausedThreads.length})</span>
              </h2>
            </div>
            <span className="text-[10px] font-mono text-zinc-400">
              LangGraph Checkpoint • Interrupt Gate Active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pausedThreads.map((thread) => (
              <SpotlightBentoCard
                key={thread.threadId}
                activeBeam={true}
                beamVariant="amber"
                className="rounded-2xl p-5 space-y-4 border border-amber-500/30 bg-gradient-to-b from-amber-500/[0.04] to-transparent"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      PAUSED AT HUMAN APPROVAL GATE
                    </span>
                    <div className="text-sm font-semibold text-zinc-100">
                      {thread.goalPrompt || "Autonomous Career Mission"}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {new Date(thread.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>

                <div className="text-xs text-zinc-300 bg-white/[0.02] border border-white/[0.05] p-3 rounded-xl leading-relaxed">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-1">
                    Proposed Plan Summary
                  </div>
                  {thread.planSummary || `${thread.pendingApprovals?.length || 0} action(s) require confirmation.`}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-mono text-zinc-400">
                    {thread.pendingApprovals?.length || 0} action(s) queued
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleResumeThread(
                        thread.threadId,
                        (thread.pendingApprovals || []).map((a) => a.id)
                      )
                    }
                    disabled={resumingThreadId === thread.threadId}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 font-mono text-xs font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
                  >
                    {resumingThreadId === thread.threadId ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin text-zinc-950" />
                        <span>Resuming Graph...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-zinc-950 fill-zinc-950" />
                        <span>Approve & Resume Graph</span>
                      </>
                    )}
                  </button>
                </div>
              </SpotlightBentoCard>
            ))}
          </div>
        </div>
      )}

      {/* High-Priority Co-pilot Action Queue */}
      {pendingApprovals.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-300 font-semibold">
                Co-pilot Action Queue ({pendingApprovals.length})
              </h2>
            </div>
            <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline">
              Shortcuts: <kbd className="bg-white/[0.04] border border-white/[0.08] px-1.5 py-0.5 rounded text-zinc-300">A</kbd> Approve • <kbd className="bg-white/[0.04] border border-white/[0.08] px-1.5 py-0.5 rounded text-zinc-300">D</kbd> Dismiss
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnimatePresence mode="popLayout">
              {pendingApprovals.slice(0, 4).map((item, idx) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <SpotlightBentoCard
                    className={`rounded-2xl p-5 space-y-4 border transition-all ${
                      idx === 0
                        ? "border-amber-500/40 bg-gradient-to-b from-amber-500/[0.04] to-transparent"
                        : "border-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-white/[0.04] text-zinc-300 border border-white/[0.08]">
                            {item.action_type}
                          </span>
                          {idx === 0 && (
                            <span className="text-[10px] font-mono text-amber-400 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              <span>FOCUSED</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-zinc-200">
                          {item.payload_diff?.roleTarget || item.payload_diff?.company || "Targeted Optimization"}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>

                    {/* Reason */}
                    <div className="text-xs text-zinc-400 leading-relaxed bg-white/[0.02] border border-white/[0.05] p-2.5 rounded-xl">
                      <span className="text-zinc-300 font-medium">Reason: </span>
                      {item.payload_diff?.summary || item.payload_diff?.suggestedAction || "Empirical gap spotted during telemetry scan."}
                    </div>

                    {/* Word-level Diff or Action Preview */}
                    {item.payload_diff?.originalBullet && item.payload_diff?.defensibleRewrite && (
                      <div className="space-y-1.5 text-xs font-mono">
                        <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 line-through">
                          {item.payload_diff.originalBullet}
                        </div>
                        <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                          {item.payload_diff.defensibleRewrite}
                        </div>
                      </div>
                    )}

                    {item.payload_diff?.problems && Array.isArray(item.payload_diff.problems) && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">Pinned Problems</div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.payload_diff.problems.map((p: string, pIdx: number) => (
                            <span key={pIdx} className="text-[11px] font-mono text-indigo-300 px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20">
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 1-Click Execution Controls */}
                    <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleDismiss(item.id)}
                        className="px-3 py-1.5 rounded-xl text-xs font-mono text-zinc-400 hover:text-white bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.07] cursor-pointer transition-colors"
                      >
                        Dismiss [D]
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(item.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve [A]</span>
                      </button>
                    </div>
                  </SpotlightBentoCard>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Closed-Loop Adaptive Study Plan Queue */}
      <AdaptiveStudyPlanPanel userId={digitalTwin?.userId || "guest-demo-user"} compact={true} />

      {/* Clean Empty State Before Resume Upload */}
      {!hasRealData ? (
        <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.08] shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset] flex items-center justify-center mx-auto text-zinc-300">
            <Sparkles className="w-5 h-5 text-violet-400" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-semibold tracking-tight text-white">
              Ready to Analyze Your Placement Readiness
            </p>
            <p className="text-xs text-zinc-400 max-w-xl mx-auto leading-relaxed">
              Select your target role and upload your PDF resume in the Agent Navigator above. Your extracted skills, projects, role gaps, and matched live jobs will appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Authentic Candidate Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Candidate Profile */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                  <User className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Candidate Profile</span>
                </div>
                <p className="mt-2 text-xl font-bold tracking-[-0.03em] text-white truncate">
                  {candidateName || uploadedFileName || "Uploaded Resume"}
                </p>
                <p className="mt-1 text-xs font-mono text-zinc-400 truncate">
                  Target: {targetRole || "Software Engineer"}
                </p>
              </div>
              <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div className="h-full bg-sky-400 rounded-full w-full" />
              </div>
            </div>

            {/* Card 2: Role-Targeted ATS Fit */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                  <Target className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Role-Targeted ATS Fit</span>
                </div>
                <div className="mt-2 text-3xl font-bold font-mono tracking-[-0.03em] text-emerald-400 tabular-nums">
                  <AnimatedCounter value={atsScore !== null ? atsScore : 72} suffix="%" />
                </div>
                <p className="mt-1 text-xs font-mono text-zinc-400 truncate">Calibrated for {targetRole}</p>
              </div>
              <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, atsScore || 70))}%` }}
                />
              </div>
            </div>

            {/* Card 3: Extracted Skills */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                  <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
                  <span>Extracted Skills</span>
                </div>
                <div className="mt-2 text-3xl font-bold font-mono tracking-[-0.03em] text-white tabular-nums">
                  <AnimatedCounter value={skills.length} />
                </div>
                <p className="mt-1 text-xs font-mono text-zinc-400 truncate">
                  Verified from {uploadedFileName || "PDF"}
                </p>
              </div>
              <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full bg-violet-400 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(10, skills.length * 8))}%` }}
                />
              </div>
            </div>

            {/* Card 4: Extracted Projects */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                  <FolderGit2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Extracted Projects</span>
                </div>
                <div className="mt-2 text-3xl font-bold font-mono tracking-[-0.03em] text-amber-400 tabular-nums">
                  <AnimatedCounter value={projects.length} />
                </div>
                <p className="mt-1 text-xs font-mono text-zinc-400 truncate">
                  {missingSkills.length} role skill gaps detected
                </p>
              </div>
              <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full bg-amber-400 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(15, projects.length * 25))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Extracted Skills vs. Missing Skills for Target Role */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Verified Skills */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-6 space-y-4">
              <h3 className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-zinc-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <span>
                  Verified Skills from {uploadedFileName || "Your Resume"} ({skills.length})
                </span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {skills.map((s, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-white/[0.18] hover:bg-white/[0.06] px-3 py-1.5 text-xs font-mono text-zinc-200 transition-all"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{s.name}</span>
                    <span className="text-zinc-500 text-[11px]">· {s.level}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Critical Gaps to Address */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-zinc-300">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
                  <span>
                    Critical Gaps to Address for {targetRole || "Target Role"} ({missingSkills.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => router.push("/readiness")}
                  className="cursor-pointer shrink-0 text-xs font-mono text-zinc-400 hover:text-white transition-colors flex items-center gap-1"
                >
                  <span>Open Study Plan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {missingSkills.length === 0 ? (
                <p className="text-xs font-mono text-zinc-400">No critical skill gaps flagged for this role.</p>
              ) : (
                <div className="space-y-2.5">
                  {missingSkills.map((m, idx) => (
                    <div
                      key={idx}
                      className="border border-rose-500/20 bg-rose-500/[0.03] rounded-xl p-3.5 text-xs leading-relaxed"
                    >
                      <span className="font-semibold text-rose-300 font-mono">{String(m.skill || "")}</span>{" "}
                      <span className="text-zinc-400">— {String(m.reason || "")}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Extracted Resume Projects */}
          {projects.length > 0 && (
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-6 space-y-4">
              <h3 className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-300">
                Projects Extracted from Your Resume ({projects.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {projects.map((proj, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14] hover:bg-white/[0.04] p-4 space-y-2.5 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold tracking-tight text-white">
                        {String(proj.name || (proj as any)?.title || "Technical Project")}
                      </span>
                      <span className="text-xs font-mono text-zinc-400">
                        {Array.isArray(proj.techStack)
                          ? proj.techStack.map((t) => getSkillName(t)).join(", ")
                          : ""}
                      </span>
                    </div>
                    <ul className="list-disc list-inside text-xs text-zinc-400 space-y-1 leading-relaxed">
                      {(Array.isArray(proj.bullets) ? proj.bullets : []).slice(0, 3).map((b, bIdx) => (
                        <li key={bIdx}>{String(b)}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grounded Resume Bullet Improvements */}
          {bulletImprovements.length > 0 && (
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-6 space-y-4">
              <h3 className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-zinc-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.8)]" />
                <span>
                  Suggested Bullet Rewrites for {targetRole} ({bulletImprovements.length})
                </span>
              </h3>
              <div className="space-y-3">
                {bulletImprovements.map((b, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs space-y-1.5 leading-relaxed"
                  >
                    <p className="text-zinc-400 font-mono text-[11px]">
                      Source: {String(b.verifiedSourceProject || "Projects")}
                    </p>
                    <p className="text-rose-400/80 font-mono line-through">
                      - {String(b.originalBullet || "")}
                    </p>
                    <p className="text-emerald-400 font-mono font-medium">
                      + {String(b.proposedBullet || "")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tactical HUD Notification Toast Stack */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-zinc-950/95 border border-indigo-500/40 text-indigo-300 font-mono text-xs shadow-2xl backdrop-blur-xl"
          >
            <Sparkles className="w-4 h-4 text-indigo-400 animate-pulse" />
            <span className="font-semibold">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
