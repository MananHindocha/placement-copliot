"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  ShieldAlert,
  Cpu,
  FolderGit2,
  CheckCircle2,
  Code2,
  Terminal,
  Zap,
  Target,
  Swords,
  Layers,
  Bot,
  Play,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";

export default function LandingHeroShowcase({
  isLoggedIn = false,
}: {
  isLoggedIn?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"bluff" | "agent" | "code">("bluff");

  // Tab 1: Simulated BKT State
  const [probeActive, setProbeActive] = useState<boolean>(false);

  // Tab 3: Simulated Code Lab Fix State
  const [fixApplied, setFixApplied] = useState<boolean>(false);

  return (
    <div className="relative min-h-screen w-full bg-[#040407] text-zinc-100 flex flex-col items-center overflow-x-hidden selection:bg-indigo-500/20 selection:text-white">
      {/* Viewport Ambient Top Spotlight */}
      <div className="viewport-ambient-aura" aria-hidden="true" />
      <div className="noise-overlay" aria-hidden="true" />

      {/* Top Floating Glass Navigation Header */}
      <header className="w-full max-w-6xl px-6 py-5 flex items-center justify-between z-20">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.1] shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset] flex items-center justify-center">
            <Bot className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-[-0.03em] text-white">Placement Co-pilot</span>
            <span className="hidden sm:inline-block ml-2 px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-[0.18em] bg-white/[0.04] text-zinc-400 border border-white/[0.06]">
              v5.0 Enterprise
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href={isLoggedIn ? "/dashboard" : "/auth/login"}
            className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-xs font-mono text-zinc-200 hover:text-white transition-all"
          >
            {isLoggedIn ? "Open Dashboard" : "Sign In"}
          </Link>
          <Link
            href={isLoggedIn ? "/dashboard" : "/auth/login"}
            className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition-all shadow-[0_1px_2px_rgba(0,0,0,0.5),0_0_15px_rgba(255,255,255,0.15)] flex items-center gap-1.5"
          >
            <span>Launch Platform</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Hero Content Stage */}
      <main className="w-full max-w-6xl px-6 pt-12 pb-24 flex flex-col items-center text-center z-10 space-y-10">
        {/* Eyebrow Pill */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/[0.08] border border-indigo-500/25 text-[11px] font-mono text-indigo-300 shadow-[0_0_15px_rgba(99,102,241,0.15)]"
        >
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
          <span className="tracking-[0.16em] uppercase font-semibold">
            AUTONOMOUS PLACEMENT OS • BKT + LANGGRAPH + WASM CV
          </span>
        </motion.div>

        {/* Display Headline */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="max-w-4xl space-y-4"
        >
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-[-0.04em] text-codeai-gradient leading-[1.08]">
            The Autonomous Career Co-pilot for Elite Engineers.
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed font-sans font-normal">
            From silent resume vulnerabilities to live Bar-Raiser defense. Powered by Bayesian Knowledge Tracing, LangGraph durable agent supervision, and 45 role-based codebase debugging labs.
          </p>
        </motion.div>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="flex flex-wrap items-center justify-center gap-3 pt-2"
        >
          <Link href={isLoggedIn ? "/dashboard" : "/auth/login"}>
            <MagneticButton size="lg" variant="primary">
              <span>Launch Mission Control</span>
              <ArrowRight className="w-4 h-4" />
            </MagneticButton>
          </Link>
          <Link href="/interview/code-comprehension">
            <MagneticButton size="lg" variant="secondary">
              <FolderGit2 className="w-4 h-4 text-zinc-400" />
              <span>Explore 45 Codebase Labs</span>
            </MagneticButton>
          </Link>
        </motion.div>

        {/* ─── SIGNATURE HERO CENTERPIECE: INTERACTIVE MINI WAR-ROOM PREVIEW ─── */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="w-full max-w-4xl mt-6 rounded-2xl bg-zinc-950/80 border border-white/[0.12] shadow-2xl backdrop-blur-2xl overflow-hidden text-left codeai-shimmer-top"
        >
          {/* Console Header & Tabs */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 mr-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/60" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 hidden sm:inline">
                Live Console:
              </span>
            </div>

            {/* 3 Interactive Mode Tabs */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setActiveTab("bluff")}
                className={`px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "bluff"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>1. BKT Bluff Probe</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("agent")}
                className={`px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "agent"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>2. LangGraph SSE Trace</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "code"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>3. Code Lab Diff</span>
              </button>
            </div>
          </div>

          {/* Console Body Tab View */}
          <div className="p-6">
            <AnimatePresence mode="wait">
              {/* TAB 1: BKT BLUFF PROBE SIMULATION */}
              {activeTab === "bluff" && (
                <motion.div
                  key="tab-bluff"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                        Bayesian Knowledge Tracing (BKT) Calibration
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5">
                        Claimed vs. Empirically Verified Technical Competence
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProbeActive(!probeActive)}
                      className={`px-3.5 py-1.5 rounded-xl font-mono text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                        probeActive
                          ? "bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300"
                          : "bg-indigo-500 hover:bg-indigo-400 text-white"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{probeActive ? "Reset Probe" : "Simulate Bar-Raiser Probe"}</span>
                    </button>
                  </div>

                  {/* Skill Row Comparison */}
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-4">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-zinc-300 font-semibold">Skill: Distributed Systems & Consensus</span>
                      <span className="text-zinc-400">Target Role: SDE-2 Backend</span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                        <span>Resume Claimed Level:</span>
                        <span className="text-white font-bold">EXPERT (88%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div className="h-full bg-white/40 rounded-full w-[88%]" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-indigo-400">BKT Empirically Verified Mastery:</span>
                        <span
                          className={`font-bold tabular-nums ${
                            probeActive ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {probeActive ? "PROBED • 42% MASTERY" : "BASELINE • 80% MASTERY"}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <motion.div
                          animate={{ width: probeActive ? "42%" : "80%" }}
                          transition={{ type: "spring", stiffness: 200, damping: 20 }}
                          className={`h-full rounded-full ${
                            probeActive ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]" : "bg-emerald-400"
                          }`}
                        />
                      </div>
                    </div>

                    {probeActive && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-mono text-rose-300 flex items-start gap-2"
                      >
                        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <strong>BLUFF RISK DETECTED: +46% DISCREPANCY.</strong> Candidate was unable to explain Raft quorum loss recovery. Agent automatically queued a 25-minute remediation drill in the Adaptive Study Plan.
                        </div>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* TAB 2: LANGGRAPH SSE TRACE */}
              {activeTab === "agent" && (
                <motion.div
                  key="tab-agent"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                        LangGraph Career Supervisor
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5">
                        Durable Multi-Day Checkpoints with Human Interrupt Gates
                      </h3>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      LIVE CHECKPOINT: THREAD-8F3K
                    </span>
                  </div>

                  <div className="rounded-xl bg-black/60 border border-white/[0.08] p-3 space-y-2 font-mono text-xs">
                    {[
                      { node: "career_supervisor", verb: "READ", status: "DONE", latency: "14ms", detail: "Loaded candidate digital twin snapshot from pgvector store." },
                      { node: "gap_synthesizer", verb: "DIFF", status: "DONE", latency: "38ms", detail: "Identified 2 unverified skills for Amazon SDE-1 OA." },
                      { node: "action_planner", verb: "QUEUE", status: "DONE", latency: "112ms", detail: "Proposed 3 high-leverage prep actions with ground-truth diffs." },
                      { node: "human_interrupt", verb: "GATE", status: "PAUSED", latency: "0ms", detail: "Execution paused at interrupt(). Awaiting candidate approval [A]." },
                    ].map((step, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-[11px] pb-1.5 border-b border-white/[0.04] last:border-b-0 last:pb-0">
                        <div className="flex items-start gap-2">
                          <span className="text-zinc-500">#{idx + 1}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                              step.status === "DONE"
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                                : "bg-amber-500/15 text-amber-300 border border-amber-500/25 animate-pulse"
                            }`}
                          >
                            {step.status}
                          </span>
                          <span className="text-zinc-200 font-semibold">{step.node}</span>
                          <span className="text-zinc-400 truncate max-w-sm hidden sm:inline">{step.detail}</span>
                        </div>
                        <span className="text-zinc-500 shrink-0">{step.latency}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* TAB 3: AI CODE LAB DIFF */}
              {activeTab === "code" && (
                <motion.div
                  key="tab-code"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                        In-Browser CommonJS Virtual Test Runner
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5">
                        LedgerFlow Payment Gateway: Floating-Point Drift Defect
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFixApplied(!fixApplied)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{fixApplied ? "Revert Bug" : "Apply Surgical Patch"}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                    <div className="p-3 rounded-xl bg-black/60 border border-white/[0.08] space-y-1">
                      <div className="text-[10px] text-zinc-500 uppercase tracking-wider">
                        Candidate Buggy Code (`money.ts`):
                      </div>
                      <pre className="text-rose-400 whitespace-pre">
                        {fixApplied
                          ? "// Replaced with integer cents calculation"
                          : `export function calculateFee(amount: number) {\n  // Bug: IEEE 754 float drift\n  return amount * 0.029 + 0.30;\n}`}
                      </pre>
                    </div>

                    <div className="p-3 rounded-xl bg-black/60 border border-emerald-500/20 space-y-1">
                      <div className="text-[10px] text-emerald-400 uppercase tracking-wider">
                        Staff Engineer Surgical Patch:
                      </div>
                      <pre className="text-emerald-300 whitespace-pre">
                        {`export function calculateFeeCents(cents: number) {\n  // Exact integer math\n  return Math.round(cents * 0.029) + 30;\n}`}
                      </pre>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-400">Virtual Test Harness Status:</span>
                    <span className={fixApplied ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                      {fixApplied ? "8/8 TESTS PASSING (100%)" : "3/8 TESTS PASSING (5 FAILING)"}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* ─── ARCHITECTURE BENTO GRID (CLOSED LOOP) ─── */}
        <div className="w-full max-w-5xl pt-12 space-y-6 text-left">
          <div className="text-center space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
              CLOSED-LOOP ARCHITECTURE
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              An Integrated Autonomous Pipeline
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SpotlightBentoCard className="p-5 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                <Target className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white">1. X-Ray Resume & ATS Scoring</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Extracts verified technical skills, scopes project achievements, and matches against live company job descriptions with Cosine TF-IDF embeddings.
              </p>
            </SpotlightBentoCard>

            <SpotlightBentoCard className="p-5 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-lg bg-violet-500/10 border border-violet-500/25 flex items-center justify-center text-violet-400">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white">2. Multimodal AI Bar-Raiser</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Autonomous LangGraph interviewer conducting dynamic technical & behavioral grills, with in-browser MediaPipe biometric composure tracking.
              </p>
            </SpotlightBentoCard>

            <SpotlightBentoCard className="p-5 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400">
                <Cpu className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white">3. BKT Student Digital Twin</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Continuously calibrates technical mastery probabilities ($P(L_t)$), pinning bluff risks whenever claimed proficiency outpaces empirical evidence.
              </p>
            </SpotlightBentoCard>

            <SpotlightBentoCard className="p-5 rounded-2xl space-y-3 md:col-span-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                <FolderGit2 className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white">4. 45-Scenario Codebase Comprehension Lab</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                5 multi-file, 18-file codebases per role across 9 engineering disciplines. Handcrafted bugs, hidden regression tests, and in-browser CommonJS execution without Docker.
              </p>
            </SpotlightBentoCard>

            <SpotlightBentoCard className="p-5 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
                <Swords className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white">5. Placement Squad Arena</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Real-time head-to-head multiplayer duels on DSA speed sprints and codebase debugging with live opponent telemetry and Elo rating adjustments.
              </p>
            </SpotlightBentoCard>
          </div>
        </div>
      </main>
    </div>
  );
}
