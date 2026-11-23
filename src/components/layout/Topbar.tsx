"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  Search,
  Sparkles,
  LogIn,
  LogOut,
  Cpu,
  Database,
  Briefcase,
  FileText,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  X,
  ShieldCheck,
  Zap,
  Calendar,
  Clock,
  ArrowRight,
  Code2,
  Terminal,
  Play,
  Pause,
  Maximize2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAgent } from "@/context/AgentProvider";
import { getEffectiveDataMode, setDemoSessionCookie } from "@/lib/supabase/config";
import {
  getStoredApplications,
  getStoredReadinessMilestones,
  getStoredResumeWorkspace,
} from "@/lib/storage-sync";
import {
  getCurrentUser,
  getUserProfile,
  signOutUser,
  type UserProfile,
} from "@/lib/services/auth.service";
import { clsx } from "clsx";
import type { KanbanCard, ReadinessMilestone, ResumeAnalysis } from "@/types";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Home",
    subtitle: "Track your placement progress at a glance",
  },
  "/resume": {
    title: "My Resume",
    subtitle: "Analyse, score, and tailor your resume for any role",
  },
  "/jobs": {
    title: "Find Jobs",
    subtitle: "Find and save roles matched to your profile",
  },
  "/tracker": {
    title: "My Applications",
    subtitle: "Manage every stage of your job search pipeline",
  },
  "/interview": {
    title: "Practice Interviews",
    subtitle: "Practice with AI-powered questions and feedback",
  },
  "/interview/question-bank": {
    title: "Standard Question Bank",
    subtitle: "Select your engineering role to practice curated technical & behavioral questions",
  },
  "/interview/resume-grill": {
    title: "Resume & Project Grill",
    subtitle: "Select your engineering role for in-depth codebase & project defense",
  },
  "/interview/dsa": {
    title: "OA & DSA Problemset",
    subtitle: "Practice coding problems, sharpen your algorithms, and prepare for technical assessments",
  },
  "/interview/customize": {
    title: "Customize by Resume & JD",
    subtitle: "Generate personalized interview questions matching your resume and target role",
  },
  "/interview/code-comprehension": {
    title: "Code Comprehension & Debugging Lab",
    subtitle: "Timed multi-file unfamiliar codebase assessment with AI pair assistant & BKT grading",
  },
  "/compete": {
    title: "Placement Squad Arena",
    subtitle: "Live multiplayer DSA speed duels and AI debugging sprints with real-time telemetry",
  },
  "/readiness": {
    title: "Study Plan",
    subtitle: "Your personalised roadmap to landing the offer",
  },
  "/auth/login": {
    title: "Authentication",
    subtitle: "Sign in or register for persistent data synchronization",
  },
};

interface SystemStatusData {
  database: {
    configured: boolean;
    mode: "live" | "demo";
    provider: string;
    details: string;
  };
  aiEngine: {
    configured: boolean;
    geminiActive: boolean;
    groqActive: boolean;
    provider: string;
    details: string;
  };
  jobFeed: {
    configured: boolean;
    openwebninjaActive: boolean;
    himalayasActive: boolean;
    details: string;
  };
  pythonParser: {
    online: boolean;
    url: string;
    details: string;
  };
}

export interface TopbarProps {
  onOpenPrepDrawer?: () => void;
  prepSummary?: {
    pct: number;
    todayCount: number;
  };
}

export default function Topbar({ onOpenPrepDrawer, prepSummary }: TopbarProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  let page = PAGE_TITLES[pathname];
  if (!page && pathname.startsWith("/interview/customize/session/")) {
    page = {
      title: "Custom Tailored Practice Interview",
      subtitle: "AI-powered personalized interview session aligned to your resume and target JD",
    };
  }
  if (!page && pathname.startsWith("/interview/resume-grill/")) {
    page = {
      title: "Resume & Project Grill Workspace",
      subtitle: "Deep-dive codebase defense, architectural trade-offs, and failure scenarios",
    };
  }
  if (!page && pathname.startsWith("/interview/question-bank/")) {
    page = {
      title: "Role Interview Workspace",
      subtitle: "AI-powered technical, behavioral, and architectural practice interview",
    };
  }
  if (!page && pathname.startsWith("/interview/dsa/")) {
    page = {
      title: "OA & DSA Problem Workspace",
      subtitle: "Live code execution, Big-O verification, and Bar-Raiser AI review",
    };
  }
  if (!page) {
    page = { title: "Dashboard", subtitle: "" };
  }

  const [mode] = useState<"demo" | "live">(getEffectiveDataMode);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // System Status Modal State
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusData, setStatusData] = useState<SystemStatusData | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Search & Notifications Popover State
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);

  // Agent State & Command Dock
  const { pendingApprovals, isExecutingAgent, refreshAgentState } = useAgent();
  const [commandDockTab, setCommandDockTab] = useState<"mission" | "search">("mission");
  const [missionPrompt, setMissionPrompt] = useState<string>("Amazon SDE-1 OA in 4 days");
  const [isStreamingSupervisor, setIsStreamingSupervisor] = useState<boolean>(false);
  const [supervisorTrace, setSupervisorTrace] = useState<Array<{
    stepIndex: number;
    verb: string;
    target: string;
    detail: string;
    timestamp: string;
    latencyMs: number;
  }>>([]);
  const [missionResultSummary, setMissionResultSummary] = useState<string | null>(null);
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
  const [isResumingThreadId, setIsResumingThreadId] = useState<string | null>(null);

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
    if (showSearchModal) {
      fetchPausedThreads();
    }
  }, [showSearchModal, fetchPausedThreads]);

  const resumeSupervisorMission = useCallback(
    async (threadId: string, approvedActionIds: string[]) => {
      if (isResumingThreadId) return;
      setIsResumingThreadId(threadId);
      setIsStreamingSupervisor(true);
      setSupervisorTrace([]);
      setMissionResultSummary(null);

      try {
        const res = await fetch("/api/agent/supervisor/resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId, approvedActionIds }),
        });

        if (!res.body) {
          setIsStreamingSupervisor(false);
          setIsResumingThreadId(null);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const ev of events) {
            if (!ev.trim()) continue;
            const eventMatch = ev.match(/^event:\s*(\w+)/m);
            const dataMatch = ev.match(/^data:\s*(.+)$/m);
            const eventName = eventMatch ? eventMatch[1] : "step";
            if (dataMatch) {
              try {
                const parsed = JSON.parse(dataMatch[1]);
                if (eventName === "step") {
                  setSupervisorTrace((prev) => [...prev, parsed]);
                } else if (eventName === "paused") {
                  setMissionResultSummary(`Graph paused again for human approval.`);
                  fetchPausedThreads();
                  refreshAgentState();
                } else if (eventName === "done") {
                  setMissionResultSummary(parsed.summary || "Resumed mission complete.");
                  fetchPausedThreads();
                  refreshAgentState();
                }
              } catch {}
            }
          }
        }
      } catch (err) {
        console.warn("Resume supervisor error:", err);
      } finally {
        setIsResumingThreadId(null);
        setIsStreamingSupervisor(false);
        fetchPausedThreads();
      }
    },
    [isResumingThreadId, fetchPausedThreads, refreshAgentState]
  );

  const runSupervisorMission = useCallback(async (customPrompt?: string) => {
    const goal = customPrompt || missionPrompt;
    if (!goal.trim() || isStreamingSupervisor) return;

    setIsStreamingSupervisor(true);
    setSupervisorTrace([]);
    setMissionResultSummary(null);

    try {
      const res = await fetch("/api/agent/supervisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalPrompt: goal }),
      });

      if (!res.body) {
        setIsStreamingSupervisor(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const ev of events) {
          if (!ev.trim()) continue;
          const eventMatch = ev.match(/^event:\s*(\w+)/m);
          const dataMatch = ev.match(/^data:\s*(.+)$/m);
          const eventName = eventMatch ? eventMatch[1] : "step";
          if (dataMatch) {
            try {
              const parsed = JSON.parse(dataMatch[1]);
              if (eventName === "step") {
                setSupervisorTrace((prev) => [...prev, parsed]);
              } else if (eventName === "paused") {
                setMissionResultSummary(
                  `Graph paused for human approval: ${parsed.requiredApprovals?.length || 1} action(s) require confirmation.`
                );
                fetchPausedThreads();
                refreshAgentState();
              } else if (eventName === "done") {
                setMissionResultSummary(parsed.summary || "Mission complete.");
                fetchPausedThreads();
                refreshAgentState();
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      console.warn("Supervisor stream error:", err);
    } finally {
      setIsStreamingSupervisor(false);
    }
  }, [missionPrompt, isStreamingSupervisor, refreshAgentState, fetchPausedThreads]);

  // Cross-Module Data for Global Search & Alerts
  const [apps, setApps] = useState<KanbanCard[]>([]);
  const [milestones, setMilestones] = useState<ReadinessMilestone[]>([]);
  const [latestResume, setLatestResume] = useState<ResumeAnalysis | null>(null);

  const lastAppsRef = useRef<string>("");
  const lastMilestonesRef = useRef<string>("");
  const lastResumeRef = useRef<string>("");

  const loadSearchAndAlertData = useCallback(() => {
    try {
      const storedApps = getStoredApplications();
      const appsStr = JSON.stringify(storedApps);
      if (appsStr !== lastAppsRef.current) {
        lastAppsRef.current = appsStr;
        setApps(Array.isArray(storedApps) ? storedApps : []);
      }

      const storedMilestones = getStoredReadinessMilestones();
      const milesStr = JSON.stringify(storedMilestones);
      if (milesStr !== lastMilestonesRef.current) {
        lastMilestonesRef.current = milesStr;
        setMilestones(Array.isArray(storedMilestones) ? storedMilestones : []);
      }

      const resumeAnalysis = getStoredResumeWorkspace()?.analysis;
      const resStr = JSON.stringify(resumeAnalysis || null);
      if (resStr !== lastResumeRef.current) {
        lastResumeRef.current = resStr;
        setLatestResume(resumeAnalysis || null);
      }
    } catch {
      // safe fallback
    }
  }, []);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadSearchAndAlertData();
      }, 150);
    };

    const initialTimer = setTimeout(() => {
      loadSearchAndAlertData();
    }, 50);

    window.addEventListener("copilot-data-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      clearTimeout(initialTimer);
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener("copilot-data-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [loadSearchAndAlertData]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
      if (e.key === "Escape") {
        setShowSearchModal(false);
        setShowNotifications(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    let isMounted = true;

    getCurrentUser()
      .then((user) => {
        if (!isMounted) return;
        setIsAuthenticated(!!user);
        return getUserProfile();
      })
      .then((userProf) => {
        if (!isMounted || !userProf) return;
        setProfile(userProf);
      })
      .catch(() => {
        // Fallback to demo profile
      });

    return () => {
      isMounted = false;
    };
  }, [pathname]);

  const fetchSystemStatus = async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/system/status");
      if (res.ok) {
        const data = await res.json();
        setStatusData(data);
      }
    } catch {
      // Fallback
    } finally {
      setLoadingStatus(false);
    }
  };

  const handleOpenStatusModal = () => {
    setShowStatusModal(true);
    fetchSystemStatus();
  };

  const handleCopyCmd = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setDemoSessionCookie(false);
    setIsAuthenticated(false);
    router.push("/auth/login");
    router.refresh();
  };

  const initials = profile?.fullName
    ? profile.fullName
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase()
    : "AK";

  return (
    <>
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#1D1D1D] bg-[#050505] sticky top-0 z-40">
        {/* Page title */}
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-semibold text-[#F5F5F5] leading-tight truncate">
            {page.title}
          </h1>
          <p className="text-xs text-[#71717A] truncate">{page.subtitle}</p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Interactive Mode & System Status Pill */}
          <button
            type="button"
            onClick={handleOpenStatusModal}
            className={clsx(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer group",
              mode === "demo"
                ? "bg-amber-500/10 border-amber-500/20 text-amber-300 hover:bg-amber-500/15 hover:border-amber-500/35"
                : "bg-emerald-500/10 border-emerald-500/20 text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-500/35"
            )}
            title="Click to view System & API Connection Status"
          >
            {mode === "demo" ? (
              <>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Demo Mode</span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>Live Mode</span>
              </>
            )}
            <span className="text-[10px] text-[#71717A] group-hover:text-[#A1A1AA] ml-0.5 hidden sm:inline">
              • Status
            </span>
          </button>

          {/* Live Agent Status Pill */}
          <button
            type="button"
            onClick={() => {
              setShowSearchModal(true);
              setCommandDockTab("mission");
            }}
            className={clsx(
              "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-all cursor-pointer shadow-sm",
              isExecutingAgent || isStreamingSupervisor
                ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-300 animate-pulse"
                : pendingApprovals.length > 0
                ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
            )}
          >
            <span
              className={clsx(
                "w-1.5 h-1.5 rounded-full",
                isExecutingAgent || isStreamingSupervisor
                  ? "bg-indigo-400 animate-ping"
                  : pendingApprovals.length > 0
                  ? "bg-amber-400 animate-pulse"
                  : "bg-zinc-500"
              )}
            />
            <span>
              {isExecutingAgent || isStreamingSupervisor
                ? "EXECUTING..."
                : pendingApprovals.length > 0
                ? `${pendingApprovals.length} ACTIONS READY`
                : "AGENT IDLE"}
            </span>
          </button>

          {/* Zen / Cinema Focus Mode Button */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("copilot:zen-mode-toggle"))}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] hover:bg-[#121212] border border-[#1D1D1D] hover:border-white/[0.2] text-xs font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer"
            title="Zen / Cinema Focus Mode (Cmd+\)"
            aria-label="Toggle Zen Focus Mode"
          >
            <Maximize2 className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden xl:inline text-[11px]">Zen</span>
          </button>

          {/* Quick Search Button */}
          <button
            type="button"
            onClick={() => setShowSearchModal(true)}
            className="hidden md:flex items-center gap-2 pl-3 pr-2.5 py-1.5 text-xs bg-[#0D0D0D] hover:bg-[#121212] border border-[#1D1D1D] hover:border-[#292929] rounded-lg text-[#A1A1AA] hover:text-[#F5F5F5] transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="text-[11px] text-[#71717A]">Search co-pilot...</span>
            <kbd className="text-[10px] bg-[#121212] border border-[#292929] px-1.5 py-0.5 rounded text-[#A1A1AA] font-mono">⌘K</kbd>
          </button>

          {/* Compact Mobile / Portrait-Tablet Preparation Drawer Trigger */}
          {onOpenPrepDrawer && (
            <button
              type="button"
              onClick={onOpenPrepDrawer}
              aria-label="Open preparation calendar and progress"
              className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[#1D1D1D] hover:border-[#292929] hover:bg-[#121212] text-xs font-medium text-[#F5F5F5] transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span className="hidden sm:inline">Prep</span>
              {prepSummary && (
                <span className="font-mono text-[11px] font-semibold text-[#F5F5F5] tabular-nums">
                  {prepSummary.pct}%
                </span>
              )}
              {prepSummary && prepSummary.todayCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              )}
            </button>
          )}

          {/* Notifications Trigger & Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications(!showNotifications);
                if (!showNotifications) setUnreadCount(0);
              }}
              aria-label="Notifications"
              className="relative flex items-center justify-center w-8 h-8 rounded-lg bg-[#0D0D0D] border border-[#1D1D1D] text-[#A1A1AA] hover:text-[#F5F5F5] hover:bg-[#121212] transition-colors focus:outline-none cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#F5F5F5] rounded-full" />
              )}
            </button>

            {/* Notification Popover Dropdown */}
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#0D0D0D] border border-[#292929] p-4 z-50 animate-fadeIn space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#1D1D1D]">
                  <h4 className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    Notifications &amp; Reminders
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-[#71717A] hover:text-[#F5F5F5] text-xs cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {/* Real Scheduled Interview notification */}
                  {apps
                    .filter((a) => a && (a.status === "Interview" || a.status === "Phone Screen" || a.nextStepDate))
                    .slice(0, 2)
                    .map((app) => (
                      <div
                        key={app.id}
                        onClick={() => {
                          setShowNotifications(false);
                          router.push("/tracker");
                        }}
                        className="p-2.5 rounded-lg bg-[#0A0A0A] border border-[#1D1D1D] hover:border-[#292929] hover:bg-[#121212] cursor-pointer transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#F5F5F5]">
                          <span>{String(app.company ?? "")}</span>
                          <span className="text-[10px] text-amber-300 font-normal">
                            {String(app.nextStepDate || "Interview")}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#71717A]">
                          {String(app.nextStep || `${app.title || "Role"} - Round scheduled.`)}
                        </p>
                      </div>
                    ))}

                  {/* High priority task reminder */}
                  {milestones
                    .filter((m) => m && !m.completed && m.priority === "high")
                    .slice(0, 2)
                    .map((m) => (
                      <div
                        key={m.id}
                        onClick={() => {
                          setShowNotifications(false);
                          router.push("/readiness");
                        }}
                        className="p-2.5 rounded-lg bg-amber-500/8 border border-amber-500/20 hover:bg-amber-500/12 cursor-pointer transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300">
                          <span>Goal Reminder</span>
                          <span className="text-[10px] text-rose-400">High Priority</span>
                        </div>
                        <p className="text-[10px] text-[#A1A1AA] leading-snug">{String(m.title ?? "")}</p>
                      </div>
                    ))}

                  {/* Resume scan reminder */}
                  {latestResume && (
                    <div
                      onClick={() => {
                        setShowNotifications(false);
                        router.push("/resume");
                      }}
                      className="p-2.5 rounded-lg bg-emerald-500/8 border border-emerald-500/20 hover:bg-emerald-500/12 cursor-pointer transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
                        <span>Resume Diagnostic</span>
                        <span className="text-[10px] text-emerald-400">{String(latestResume.matchScore ?? 0)}% Match</span>
                      </div>
                      <p className="text-[10px] text-[#71717A]">
                        ATS Score: {String(latestResume.atsScore ?? 0)}%. Ready for application tailoring.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#1D1D1D] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setUnreadCount(0);
                      setShowNotifications(false);
                    }}
                    className="text-[11px] text-[#71717A] hover:text-[#F5F5F5] cursor-pointer transition-colors"
                  >
                    Clear reminders
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sign In link or Sign Out button */}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-rose-400 hover:bg-[#121212] rounded-lg border border-[#1D1D1D] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          ) : (
            <Link
              href="/auth/login"
              onClick={() => setDemoSessionCookie(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#000000] bg-[#F5F5F5] hover:bg-[#E4E4E7] rounded-lg border border-[#F5F5F5] transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}

          {/* User Avatar */}
          <div
            title={profile?.fullName || "User Profile"}
            className="w-8 h-8 rounded-lg bg-[#121212] border border-[#292929] flex items-center justify-center cursor-pointer"
          >
            <span className="text-xs font-bold text-[#F5F5F5]">{initials}</span>
          </div>
        </div>
      </header>

      {/* Interactive System Status & API Key Configuration Modal */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-fadeIn">
          <div className="w-full max-w-2xl bg-[#0D0D0D] border border-[#292929] rounded-2xl overflow-hidden space-y-5 p-6 relative text-left">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-[#1D1D1D]">
              <div>
                <h3 className="text-base font-bold text-[#F5F5F5] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#A1A1AA]" />
                  System & API Connection Status
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-1">
                  Real-time connection status for database and AI services.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchSystemStatus}
                  className="p-1.5 rounded-lg border border-[#292929] text-[#A1A1AA] hover:text-[#F5F5F5] hover:bg-[#121212] transition-colors text-xs flex items-center gap-1 cursor-pointer"
                  title="Refresh status"
                >
                  <RefreshCw
                    className={clsx(
                      "w-3.5 h-3.5",
                      loadingStatus ? "animate-spin text-[#F5F5F5]" : ""
                    )}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStatusModal(false)}
                  className="p-1 rounded-lg text-[#71717A] hover:text-[#F5F5F5] hover:bg-[#121212] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Service Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[60vh] overflow-y-auto pr-1">
              {/* 1. Database & Persistence */}
              <div className="p-3.5 rounded-xl border border-[#1D1D1D] bg-[#0A0A0A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-[#A1A1AA]" />
                    Supabase PostgreSQL
                  </span>
                  {statusData?.database.configured ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> Live Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      Demo Mode
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {statusData?.database.details || "Local in-memory store active with sample applications and jobs."}
                </p>
                <a
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-[#F5F5F5] hover:text-[#A1A1AA] underline font-semibold"
                >
                  Get free Supabase keys <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>

              {/* 2. Primary AI Engine */}
              <div className="p-3.5 rounded-xl border border-[#1D1D1D] bg-[#0A0A0A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#A78BFA]" />
                    Gemini 2.0 Flash
                  </span>
                  {statusData?.aiEngine.geminiActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      Offline Mode
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {statusData?.aiEngine.geminiActive
                    ? "Live AI model reasoning for job matching and bullet rewriting."
                    : "Built-in resume and keyword analysis active."}
                </p>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-[#F5F5F5] hover:text-[#A1A1AA] underline font-semibold"
                >
                  Get free Gemini API key <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>

              {/* 3. Live Job Search Feed */}
              <div className="p-3.5 rounded-xl border border-[#1D1D1D] bg-[#0A0A0A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-emerald-400" />
                    OpenWeb Ninja + Himalayas APIs
                  </span>
                  {statusData?.jobFeed.openwebninjaActive && statusData?.jobFeed.himalayasActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> Both Active
                    </span>
                  ) : statusData?.jobFeed.openwebninjaActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> OpenWeb Ninja
                    </span>
                  ) : statusData?.jobFeed.himalayasActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> Himalayas
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#121212] text-[#F5F5F5] border border-[#292929]">
                      Demo Catalog
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {statusData?.jobFeed.details ||
                    "OpenWeb Ninja (India/Global JSearch) + Himalayas Remote APIs active."}
                </p>
                <div className="flex items-center gap-4 text-[10px] text-[#A1A1AA] font-semibold">
                  <span>Primary: OpenWeb Ninja (JSearch)</span>
                  <span>•</span>
                  <span>Remote: Himalayas App</span>
                </div>
              </div>

              {/* 4. Local Python Resume Parser */}
              <div className="p-3.5 rounded-xl border border-[#1D1D1D] bg-[#0A0A0A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-amber-400" />
                    Python PDF/DOCX Parser
                  </span>
                  {statusData?.pythonParser.online ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> PyMuPDF Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#121212] text-[#A1A1AA] border border-[#292929]">
                      Internal Buffer Parser
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {statusData?.pythonParser.details || "Local microservice running on port 8000."}
                </p>
                <div className="flex items-center justify-between text-[10px] bg-[#080808] border border-[#1D1D1D] p-1.5 rounded-lg font-mono text-[#F5F5F5]">
                  <span className="truncate">uvicorn main:app --reload --port 8000</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCmd(
                        "cd python-parser && uvicorn main:app --reload --port 8000",
                        "py-cmd"
                      )
                    }
                    className="ml-2 text-[#F5F5F5] hover:text-[#A1A1AA] shrink-0 cursor-pointer"
                    title="Copy start command"
                  >
                    {copiedKey === "py-cmd" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-[#1D1D1D] flex items-center justify-between">
              <span className="text-[11px] text-[#71717A]">
                Configure keys anytime in <code className="text-[#F5F5F5]">.env.local</code>
              </span>
              <button
                type="button"
                onClick={() => setShowStatusModal(false)}
                className="px-4 py-1.5 bg-[#F5F5F5] hover:bg-[#E4E4E7] text-[#000000] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── GLOBAL CO-PILOT COMMAND DOCK & SEARCH MODAL (Ctrl+K / Cmd+K) ──────── */}
      <AnimatePresence>
        {showSearchModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/85 backdrop-blur-xl"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowSearchModal(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={clsx(
                "w-full max-w-xl rounded-2xl bg-[#09090f]/95 border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col",
                isStreamingSupervisor && "codeai-border-beam"
              )}
            >
            {/* Command Dock Tab Switcher */}
            <div className="flex items-center justify-between px-4 py-2.5 bg-white/[0.02] border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCommandDockTab("mission")}
                  className={clsx(
                    "px-3 py-1 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5",
                    commandDockTab === "mission"
                      ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Autonomous Mission Dock</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCommandDockTab("search")}
                  className={clsx(
                    "px-3 py-1 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5",
                    commandDockTab === "search"
                      ? "bg-white/[0.08] text-white border border-white/[0.12]"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search &amp; Jump</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="text-[10px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-2 py-0.5 rounded text-zinc-400 hover:text-white font-mono cursor-pointer transition-colors"
              >
                ESC
              </button>
            </div>

            {/* TAB 1: Autonomous Career Mission Dock */}
            {commandDockTab === "mission" ? (
              <div className="p-4 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-indigo-400">
                      Submit Career Goal / Autonomous Mission
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">LangGraph Supervisor</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={missionPrompt}
                      onChange={(e) => setMissionPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") runSupervisorMission();
                      }}
                      placeholder="e.g. I have an Amazon SDE-1 OA in 4 days"
                      className="w-full bg-[#050508] border border-white/[0.08] focus:border-indigo-500/40 rounded-xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-400 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => runSupervisorMission()}
                      disabled={isStreamingSupervisor || !missionPrompt.trim()}
                      className="shrink-0 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer shadow-sm flex items-center gap-1.5"
                    >
                      {isStreamingSupervisor ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5 animate-spin text-zinc-950" />
                          <span>Running...</span>
                        </>
                      ) : (
                        <>
                          <span>Execute</span>
                          <ArrowRight className="w-3.5 h-3.5 text-zinc-950" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 3 Contextual Mission Presets */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Contextual Mission Presets
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Amazon SDE-1 OA in 4 days",
                      "Google Full-Stack Distributed Systems Drill",
                      "Clear all Resume Bluff Risks & Re-score",
                      "Rebalance Study Plan from Recent Code Comprehension & Interview Gaps",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setMissionPrompt(preset);
                          runSupervisorMission(preset);
                        }}
                        disabled={isStreamingSupervisor}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-[11px] text-zinc-300 hover:text-white transition-all cursor-pointer font-mono"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Paused Multi-Day LangGraph Missions */}
                {pausedThreads.length > 0 && (
                  <div className="space-y-2 p-3 rounded-xl bg-amber-500/[0.06] border border-amber-500/20">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-amber-400 font-semibold flex items-center gap-1.5">
                        <Pause className="w-3.5 h-3.5 text-amber-400" />
                        <span>Paused Multi-Day Missions ({pausedThreads.length})</span>
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">Durable Checkpoint Active</span>
                    </div>
                    <div className="space-y-2">
                      {pausedThreads.map((thread) => (
                        <div
                          key={thread.threadId}
                          className="p-2.5 rounded-lg bg-zinc-950/80 border border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-medium text-zinc-200 truncate">
                              {thread.goalPrompt || "Autonomous Career Mission"}
                            </div>
                            <div className="text-[11px] text-zinc-400 font-mono truncate">
                              {thread.planSummary || `${thread.pendingApprovals?.length || 0} action(s) awaiting approval`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              resumeSupervisorMission(
                                thread.threadId,
                                (thread.pendingApprovals || []).map((a) => a.id)
                              )
                            }
                            disabled={isStreamingSupervisor || isResumingThreadId === thread.threadId}
                            className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 font-mono text-xs font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
                          >
                            {isResumingThreadId === thread.threadId ? (
                              <>
                                <Sparkles className="w-3 h-3 animate-spin text-zinc-950" />
                                <span>Resuming...</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 text-zinc-950 fill-zinc-950" />
                                <span>Approve & Resume Graph</span>
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Glass-Box Live Execution Trace */}
                {(isStreamingSupervisor || supervisorTrace.length > 0) && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                      <span className="text-zinc-400 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Live Execution Trace</span>
                      </span>
                      {isStreamingSupervisor && (
                        <span className="text-indigo-400 animate-pulse">STREAMING SSE...</span>
                      )}
                    </div>
                    <div className="rounded-xl bg-[#050508] border border-white/[0.08] p-3 font-mono text-[11px] space-y-1.5 max-h-52 overflow-y-auto">
                      {supervisorTrace.map((step, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-zinc-300 leading-relaxed">
                          <span className="text-zinc-400 shrink-0">
                            [{String(step.stepIndex).padStart(2, "0")}]
                          </span>
                          <span
                            className={clsx(
                              "font-semibold shrink-0 text-[10px] px-1.5 py-0.2 rounded",
                              step.verb === "READ"
                                ? "bg-sky-500/10 text-sky-300"
                                : step.verb === "FETCH"
                                ? "bg-amber-500/10 text-amber-300"
                                : step.verb === "MATCH"
                                ? "bg-emerald-500/10 text-emerald-300"
                                : step.verb === "QUEUE"
                                ? "bg-violet-500/10 text-violet-300"
                                : "bg-white/[0.08] text-zinc-200"
                            )}
                          >
                            {step.verb}
                          </span>
                          <span className="text-zinc-300 break-words flex-1">{step.detail}</span>
                          <span className="text-zinc-400 text-[10px] shrink-0 tabular-nums">
                            {step.latencyMs}ms
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mission Complete & Direct Deep-Links */}
                {missionResultSummary && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs text-zinc-100 font-medium truncate">
                        {missionResultSummary}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSearchModal(false);
                        router.push("/dashboard");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 transition-colors shrink-0 cursor-pointer shadow-sm"
                    >
                      View Action Queue
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* TAB 2: Standard Search & Jump */
              <>
                <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08] bg-[#050508]">
                  <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search jobs, tracked applications, readiness goals, or pages..."
                    className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                    autoFocus
                  />
                </div>

                <div className="max-h-80 overflow-y-auto p-3 space-y-3 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider px-2 mb-1">
                      Navigation
                    </p>
                    <div className="space-y-1">
                      {[
                        { label: "Overview & Dashboard", href: "/dashboard", desc: "KPIs & Action Queue" },
                        { label: "Resume Studio", href: "/resume", desc: "ATS scanner & diagnostic" },
                        { label: "Job Discovery", href: "/jobs", desc: "Find matched jobs" },
                        { label: "Application Tracker", href: "/tracker", desc: "Kanban pipeline" },
                        { label: "AI Practice Interview Coach", href: "/interview", desc: "Adaptive mock interview studio" },
                        { label: "Placement Readiness Plan", href: "/readiness", desc: "Probabilistic readiness model" },
                      ]
                        .filter(
                          (p) =>
                            !searchQuery.trim() ||
                            p.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            p.desc.toLowerCase().includes(searchQuery.toLowerCase())
                        )
                        .map((item) => (
                          <button
                            key={item.href}
                            type="button"
                            onClick={() => {
                              setShowSearchModal(false);
                              router.push(item.href);
                            }}
                            className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-white/[0.04] text-left text-zinc-300 hover:text-white transition-colors group cursor-pointer"
                          >
                            <span className="font-medium text-zinc-100">{item.label}</span>
                            <span className="text-[11px] text-zinc-400 group-hover:text-zinc-200 flex items-center gap-1">
                              {item.desc} <ArrowRight className="w-3 h-3" />
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Tracked Applications matching query */}
                  {apps.filter(
                    (a) =>
                      searchQuery.trim() &&
                      ((typeof a.company === "string" && a.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
                        (typeof a.title === "string" && a.title.toLowerCase().includes(searchQuery.toLowerCase())))
                  ).length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider px-2 mb-1">
                        Tracked Applications
                      </p>
                      <div className="space-y-1">
                        {apps
                          .filter(
                            (a) =>
                              searchQuery.trim() &&
                              ((typeof a.company === "string" && a.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
                                (typeof a.title === "string" && a.title.toLowerCase().includes(searchQuery.toLowerCase())))
                          )
                          .slice(0, 4)
                          .map((app) => (
                            <button
                              key={app.id}
                              type="button"
                              onClick={() => {
                                setShowSearchModal(false);
                                router.push("/tracker");
                              }}
                              className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors cursor-pointer"
                            >
                              <div>
                                <span className="font-medium text-zinc-100 block">{app.company}</span>
                                <span className="text-[11px] text-zinc-400">{app.title}</span>
                              </div>
                              <span className="text-[10px] font-mono text-indigo-300">
                                {app.status}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Readiness Milestones matching query */}
                  {milestones.filter(
                    (m) =>
                      searchQuery.trim() &&
                      typeof m.title === "string" &&
                      m.title.toLowerCase().includes(searchQuery.toLowerCase())
                  ).length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider px-2 mb-1">
                        Readiness Goals
                      </p>
                      <div className="space-y-1">
                        {milestones
                          .filter(
                            (m) =>
                              searchQuery.trim() &&
                              typeof m.title === "string" &&
                              m.title.toLowerCase().includes(searchQuery.toLowerCase())
                          )
                          .slice(0, 3)
                          .map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setShowSearchModal(false);
                                router.push("/readiness");
                              }}
                              className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors cursor-pointer"
                            >
                              <span className="text-zinc-200 truncate max-w-xs">{String(m.title ?? "")}</span>
                              <span className="text-[10px] text-zinc-500">{m.completed ? "Done" : "Pending"}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
