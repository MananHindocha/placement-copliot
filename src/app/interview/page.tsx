"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Flame,
  Code2,
  Sparkles,
  ArrowRight,
  Brain,
  Activity,
  FolderGit2,
} from "lucide-react";
import { getAllCustomInterviewSessions, type CustomInterviewSession } from "@/lib/custom-interview-storage";
import { DSA_OA_PROBLEMS } from "@/lib/dsa-oa-questions";

interface InterviewModeCard {
  number: string;
  title: string;
  description: string;
  icon: typeof BookOpen;
  route: string;
  accent: {
    border: string;
    borderHover: string;
    glow: string;
    iconBg: string;
    iconColor: string;
    badgeBg: string;
    badgeColor: string;
    arrowColor: string;
    numberColor: string;
  };
  tags: string[];
  actionText: string;
}

const INTERVIEW_MODES: InterviewModeCard[] = [
  {
    number: "01",
    title: "Coding Practice",
    description: "Solve algorithm problems with an AI evaluator giving real feedback.",
    icon: Code2,
    route: "/interview/dsa",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-violet-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-violet-500/30 shadow-inner",
      iconColor: "text-violet-300",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: [`${DSA_OA_PROBLEMS.length} OA Problems`, "Multi-Language IDE", "Test Runner", "Big-O Verification"],
    actionText: "Start Practice",
  },
  {
    number: "02",
    title: "Technical Interview",
    description: "Answer technical questions for your target role. Get scored on depth and clarity.",
    icon: BookOpen,
    route: "/interview/question-bank",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-cyan-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-cyan-500/30 shadow-inner",
      iconColor: "text-cyan-300",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: ["Role-Specific", "STAR Framework", "Voice Practice"],
    actionText: "Start Practice",
  },
  {
    number: "03",
    title: "Talk About Your Resume",
    description: "Practice explaining your projects and experience out loud.",
    icon: Flame,
    route: "/interview/resume-grill",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-amber-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-amber-500/30 shadow-inner",
      iconColor: "text-amber-400",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: ["GitHub Deep-Grill", "Architecture Defense", "System Trade-offs", "Failure Recovery"],
    actionText: "Start Practice",
  },
  {
    number: "04",
    title: "Practice for a Specific Job",
    description: "Paste any job description and get an interview tailored to that role.",
    icon: Sparkles,
    route: "/interview/customize",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-purple-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-purple-500/30 shadow-inner",
      iconColor: "text-purple-300",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: ["Resume & JD Match", "Company Presets", "Tailored Questions"],
    actionText: "Start Practice",
  },
  {
    number: "05",
    title: "Telemetry Replay Debugger",
    description: "Inspect multi-track composure curves, speech pace, and Staff-level Bar-Raiser answer rewrites.",
    icon: Activity,
    route: "/interview/replay/demo-session",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-indigo-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-indigo-500/30 shadow-inner",
      iconColor: "text-indigo-400",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: ["Composure Curves", "Staff Bar-Raiser Rewrites", "Speech WPM", "SPOF Defense"],
    actionText: "Launch Debugger",
  },
  {
    number: "06",
    title: "Code Comprehension & Debugging Lab",
    description: "Timed multi-file unfamiliar codebase debugging (18-24 files) with an AI pair assistant, ground-truth reveal, and BKT mastery grading.",
    icon: FolderGit2,
    route: "/interview/code-comprehension",
    accent: {
      border: "border-white/[0.08]",
      borderHover: "hover:border-emerald-500/30",
      glow: "",
      iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-emerald-500/30 shadow-inner",
      iconColor: "text-emerald-400",
      badgeBg: "bg-white/[0.03]",
      badgeColor: "text-zinc-400",
      arrowColor: "text-zinc-400 group-hover:text-white",
      numberColor: "text-zinc-500 font-mono",
    },
    tags: ["18-24 File Codebases", "In-Browser Test Runner", "AI Collaboration Scoring", "Ground-Truth Diff Reveal"],
    actionText: "Launch Lab",
  },
];

export default function InterviewLandingPage() {
  const [sessions, setSessions] = useState<CustomInterviewSession[]>([]);

  useEffect(() => {
    try {
      const stored = getAllCustomInterviewSessions();
      setSessions(stored);
    } catch {
      setSessions([]);
    }
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-fadeIn">
      <title>Practice Interviews</title>

      {/* ─── HEADER ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
              Multi-Modal Technical Simulation
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/[0.04] text-violet-400 border border-white/[0.08] shadow-inner">
              <Brain className="w-5 h-5" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-codeai-gradient">
              Practice Interviews
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed mt-1.5">
            Choose your interview mode and prepare for your next technical interview.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-medium bg-white/[0.03] border border-white/[0.08] text-zinc-400 self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>4 INTERVIEW MODES AVAILABLE</span>
        </div>
      </div>

      {/* ─── FOUR LARGE RECTANGULAR NAVIGATION CARDS (VERTICAL STACK) ───────── */}
      <div className="space-y-4">
        {INTERVIEW_MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <Link
              key={mode.number}
              href={mode.route}
              className={`group block relative rounded-2xl codeai-bento-card codeai-shimmer-top p-6 transition-all duration-300 hover:border-white/[0.18] hover:shadow-[0_0_35px_-10px_rgba(255,255,255,0.08)] cursor-pointer`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                {/* Left Section: Icon & Numbered Indicator */}
                <div className="flex items-center gap-4 shrink-0">
                  <div
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${mode.accent.iconBg}`}
                  >
                    <Icon className={`w-6 h-6 transition-colors ${mode.accent.iconColor}`} />
                  </div>
                  <div>
                    <span className={`text-[10px] font-mono tracking-widest uppercase ${mode.accent.numberColor}`}>
                      MODE {mode.number}
                    </span>
                    <div className="text-[11px] text-zinc-500 font-mono">Select to open</div>
                  </div>
                </div>

                {/* Middle Section: Mode Title, Description, and Category Tags */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-bold text-zinc-100 group-hover:text-white transition-colors tracking-tight">
                      {mode.title}
                    </h2>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {mode.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {mode.tags.map((tag) => (
                      <span
                        key={tag}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-md border border-white/[0.06] transition-colors ${mode.accent.badgeBg} ${mode.accent.badgeColor}`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right Section: Action Indicator & Hover Arrow */}
                <div className="flex items-center gap-2.5 text-xs font-semibold pt-2 md:pt-0 border-t md:border-t-0 border-white/[0.08] md:border-none shrink-0 self-start md:self-center">
                  <span className={`transition-colors font-medium ${mode.accent.arrowColor}`}>
                    {mode.actionText}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-full border border-white/[0.08] bg-white/[0.04] flex items-center justify-center transition-all group-hover:bg-white group-hover:text-zinc-950 group-hover:translate-x-0.5 ${mode.accent.arrowColor}`}
                  >
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* ─── RECENT SESSIONS SECTION & EMPTY STATE ───────── */}
      <div className="pt-6 border-t border-white/[0.08] space-y-4">
        <h2 className="text-base font-bold text-zinc-100 tracking-tight">
          Recent Practice Sessions
        </h2>

        {sessions.length === 0 ? (
          <div className="p-8 rounded-2xl codeai-bento-card text-center">
            <p className="text-xs text-zinc-500 font-mono">
              You haven&apos;t done any practice sessions yet. Pick a mode above to start.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sessions.slice(0, 4).map((s) => (
              <Link
                key={s.sessionId}
                href={`/interview/customize/session/${s.sessionId}`}
                className="p-4 rounded-xl codeai-bento-card hover:border-white/[0.18] transition-all flex items-center justify-between group"
              >
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200 group-hover:text-white transition-colors">{s.targetRole}</h3>
                  <p className="text-xs text-zinc-500 font-mono mt-0.5">
                    {s.targetCompany ? `${s.targetCompany} · ` : ""}{s.generatedQuestions?.length || 0} questions · {s.difficulty}
                  </p>
                </div>
                <div className="w-7 h-7 rounded-full bg-white/[0.03] border border-white/[0.06] flex items-center justify-center group-hover:bg-white group-hover:text-zinc-950 transition-all">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
