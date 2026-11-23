"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  Search,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Send,
  Copy,
  Check,
  Lock,
  ChevronRight,
  ChevronDown,
  Terminal,
  Cpu,
  Layers,
  ArrowRight,
  ShieldAlert,
  GitCommit,
  Bot,
  ExternalLink,
  Flame,
  X,
  FileDiff,
  Maximize2,
  Minimize2,
  Loader2,
} from "lucide-react";
import { SpotlightBentoCard } from "@/components/ui/SpotlightBentoCard";
import { handleEditorKeyDown } from "./interview-common";
import {
  SCENARIOS,
  type CodebaseScenario,
  type GroundTruthBug,
} from "@/lib/code-comprehension/scenarios";
import { SCENARIO_CATALOG, type ScenarioCatalogEntry } from "@/lib/code-comprehension/catalog";
import {
  executeVirtualTests,
  computeCodebaseDiff,
  type VirtualRunSummary,
  type DiffSummary,
} from "@/lib/code-comprehension/virtual-runner";
import type { ComprehensionEvaluationReport } from "@/app/api/interview/code-comprehension/evaluate/route";
import type { StudyPlanTask } from "@/types/study-plan";
import { dispatchCopilotUpdate } from "@/lib/storage-sync";

export interface CodeComprehensionLabProps {
  initialScenarioId?: string;
  arenaMode?: boolean;
  timeLimitMinutes?: number;
  onArenaProgressUpdate?: (
    status: "READING" | "CODING" | "PROMPTING_AI" | "TESTING" | "SUBMITTED",
    testsPassed: number,
    totalTests: number,
    score: number
  ) => void;
  onArenaFinished?: (report: ComprehensionEvaluationReport) => void;
}

export default function CodeComprehensionLab({
  initialScenarioId = "ledgerflow",
  arenaMode = false,
  timeLimitMinutes,
  onArenaProgressUpdate,
  onArenaFinished,
}: CodeComprehensionLabProps) {
  const [scenarioId, setScenarioId] = useState<string>(initialScenarioId);
  const [currentScenario, setCurrentScenario] = useState<CodebaseScenario>(
    () => SCENARIOS[initialScenarioId] || SCENARIOS.ledgerflow
  );
  const [baselineFiles, setBaselineFiles] = useState<Record<string, string>>(
    () => ({ ...(SCENARIOS[initialScenarioId] || SCENARIOS.ledgerflow).files })
  );
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [isLoadingScenario, setIsLoadingScenario] = useState<boolean>(false);

  // Virtual Filesystem State
  const [virtualFiles, setVirtualFiles] = useState<Record<string, string>>(
    () => ({ ...(SCENARIOS[initialScenarioId] || SCENARIOS.ledgerflow).files })
  );
  const [activeFile, setActiveFile] = useState<string>(
    (SCENARIOS[initialScenarioId] || SCENARIOS.ledgerflow).activeFile
  );
  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const s = SCENARIOS[initialScenarioId] || SCENARIOS.ledgerflow;
    const testFile = Object.keys(s.files).find((f) => f.startsWith("tests/")) || "";
    return [s.activeFile, testFile, "README.md"].filter(Boolean);
  });
  const [viewMode, setViewMode] = useState<"editor" | "diff">("editor");

  // Countdown Timer
  const scenarioTimeSec = (timeLimitMinutes || currentScenario.estimatedMinutes) * 60;
  const [secondsRemaining, setSecondsRemaining] = useState<number>(scenarioTimeSec);
  const [timerActive, setTimerActive] = useState<boolean>(true);

  // Explorer & Search State
  const [leftTab, setLeftTab] = useState<"explorer" | "search">("explorer");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    src: true,
    "src/core": true,
    "src/services": true,
    "src/utils": true,
    "src/repositories": true,
    "src/middleware": true,
    "src/config": true,
    tests: true,
  });

  // Test Runner & Console Drawer State
  const [bottomDrawerTab, setBottomDrawerTab] = useState<"tests" | "console">("tests");
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(true);
  const [isRunningTests, setIsRunningTests] = useState<boolean>(false);
  const [testSummary, setTestSummary] = useState<VirtualRunSummary | null>(null);

  // Precision IDE Split-Pane Resizing & Green Sweep State
  const [leftWidth, setLeftWidth] = useState<number>(260);
  const [rightWidth, setRightWidth] = useState<number>(360);
  const [drawerHeight, setDrawerHeight] = useState<number>(240);
  const [justPassedAll, setJustPassedAll] = useState<boolean>(false);

  const startDragLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMouseMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      setLeftWidth(Math.max(180, Math.min(460, startW + delta)));
    };
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const startDragRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMouseMove = (ev: MouseEvent) => {
      const delta = startX - ev.clientX;
      setRightWidth(Math.max(260, Math.min(560, startW + delta)));
    };
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const startDragDrawer = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = drawerHeight;
    const onMouseMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      setDrawerHeight(Math.max(120, Math.min(500, startH + delta)));
    };
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // AI Pair Assistant State
  const [chatHistory, setChatHistory] = useState<
    Array<{
      id: string;
      role: "user" | "assistant";
      content: string;
      timestamp: string;
      coachingTag?: string;
      promptScore?: number;
    }>
  >([
    {
      id: "intro-1",
      role: "assistant",
      content: `Hello! I'm your AI Pair Assistant for the **${currentScenario.title}** comprehension lab.\n\nYou have **${currentScenario.estimatedMinutes} minutes** to investigate the unfamiliar repository, isolate the 3 root causes behind the failing tests, and fix them with surgical minimalism.\n\nUse the **Attach Active File** chip below to share targeted context rather than dumping entire files. Let's begin!`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [chatInput, setChatInput] = useState<string>("");
  const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
  const [attachedFiles, setAttachedFiles] = useState<Array<{ path: string; snippet?: string }>>([]);
  const [promptLogs, setPromptLogs] = useState<Array<any>>([]);
  const [copiedSnippetId, setCopiedSnippetId] = useState<string | null>(null);

  // Submission & Diagnostic Report State
  const [showSubmitModal, setShowSubmitModal] = useState<boolean>(false);
  const [rootCauseDefenseText, setRootCauseDefenseText] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [evaluationReport, setEvaluationReport] = useState<ComprehensionEvaluationReport | null>(null);
  const [queuedActionMessage, setQueuedActionMessage] = useState<string | null>(null);

  const ROLE_OPTIONS = [
    { id: "all", label: "All Roles" },
    { id: "backend-engineer", label: "Backend" },
    { id: "frontend-developer", label: "Frontend" },
    { id: "full-stack-sde", label: "Full Stack" },
    { id: "ml-data-engineer", label: "Data / ML" },
    { id: "devops-cloud-engineer", label: "DevOps" },
    { id: "cloud-sre", label: "Cloud SRE" },
    { id: "data-analyst", label: "Data Analyst" },
    { id: "mobile-app-developer", label: "Mobile" },
    { id: "cybersecurity-systems-engineer", label: "Cybersecurity" },
  ];

  const filteredScenarios = useMemo(() => {
    if (selectedRole === "all") return SCENARIO_CATALOG;
    return SCENARIO_CATALOG.filter((s) => s.roleId === selectedRole);
  }, [selectedRole]);

  // Reset scenario files when scenario changes
  const handleSwitchScenario = async (nextId: string) => {
    if (nextId === scenarioId && Object.keys(virtualFiles).length > 0) return;
    setIsLoadingScenario(true);
    try {
      let nextScenario: CodebaseScenario | null = SCENARIOS[nextId] || null;
      if (!nextScenario) {
        const res = await fetch(`/api/interview/code-comprehension/scenarios/${nextId}`);
        const data = await res.json();
        if (data.success && data.scenario) {
          nextScenario = data.scenario;
        }
      }
      if (!nextScenario) return;

      setScenarioId(nextId);
      setCurrentScenario(nextScenario);
      setBaselineFiles({ ...nextScenario.files });
      setVirtualFiles({ ...nextScenario.files });
      setActiveFile(nextScenario.activeFile);
      const testFile = Object.keys(nextScenario.files).find((f) => f.startsWith("tests/")) || "";
      setOpenTabs([nextScenario.activeFile, testFile, "README.md"].filter(Boolean));
      setSecondsRemaining((timeLimitMinutes || nextScenario.estimatedMinutes) * 60);
      setTestSummary(null);
      setPromptLogs([]);
      setEvaluationReport(null);
      setTimerActive(true);
      setChatHistory([
        {
          id: `intro-${Date.now()}`,
          role: "assistant",
          content: `Switched to **${nextScenario.title}**. Review \`README.md\` and run the initial test suite to observe the failing assertions.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } catch (err) {
      console.warn("Failed to load scenario:", err);
    } finally {
      setIsLoadingScenario(false);
    }
  };

  // Mount hook if initialScenarioId is from external pack
  useEffect(() => {
    if (initialScenarioId && !SCENARIOS[initialScenarioId]) {
      void handleSwitchScenario(initialScenarioId);
    }
  }, [initialScenarioId]);

  // Timer Tick Interval
  useEffect(() => {
    if (!timerActive || evaluationReport) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          setTimerActive(false);
          setShowSubmitModal(true); // Auto-trigger submit modal on expiration
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerActive, evaluationReport]);

  // Calculate live diff against loaded scenario baseline
  const diffSummary = useMemo<DiffSummary>(() => {
    return computeCodebaseDiff(baselineFiles, virtualFiles);
  }, [baselineFiles, virtualFiles]);

  // Run Virtual Tests
  const handleRunTests = async () => {
    setIsRunningTests(true);
    onArenaProgressUpdate?.("TESTING", testSummary?.passedCount || 0, testSummary?.totalCount || 8, 50);
    try {
      const summary = await executeVirtualTests(scenarioId, virtualFiles, false);
      summary.diffSummary = diffSummary;
      setTestSummary(summary);
      if (summary.passedCount === summary.totalCount && summary.totalCount > 0) {
        setJustPassedAll(true);
        setTimeout(() => setJustPassedAll(false), 2500);
      }
      onArenaProgressUpdate?.(
        "CODING",
        summary.passedCount,
        summary.totalCount,
        Math.round((summary.passedCount / (summary.totalCount || 1)) * 100)
      );
    } catch (err: any) {
      console.warn("Test runner error:", err);
    } finally {
      setIsRunningTests(false);
    }
  };

  // Initial Automated Test Run on mount and scenario switch
  useEffect(() => {
    void handleRunTests();
  }, [scenarioId, baselineFiles]);

  // Hotkey listener: Ctrl+Enter runs tests, Ctrl+Shift+F switches to search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void handleRunTests();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "F" || e.key === "f")) {
        e.preventDefault();
        setLeftTab("search");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [virtualFiles, scenarioId, diffSummary]);

  // Code editor change
  const handleCodeChange = (newCode: string) => {
    if (activeFile.startsWith("tests/")) return; // Read-only lock
    setVirtualFiles((prev) => ({
      ...prev,
      [activeFile]: newCode,
    }));
    onArenaProgressUpdate?.("CODING", testSummary?.passedCount || 0, testSummary?.totalCount || 8, 60);
  };

  // Tree directory builder
  const folderTree = useMemo(() => {
    const paths = Object.keys(virtualFiles).sort();
    const tree: Record<string, string[]> = {
      root: [],
      "src/config": [],
      "src/core": [],
      "src/services": [],
      "src/middleware": [],
      "src/utils": [],
      "src/repositories": [],
      tests: [],
    };

    for (const p of paths) {
      if (!p.includes("/")) {
        tree.root.push(p);
      } else {
        const parts = p.split("/");
        const folder = parts.slice(0, -1).join("/");
        if (!tree[folder]) tree[folder] = [];
        tree[folder].push(p);
      }
    }
    return tree;
  }, [virtualFiles]);

  // Search Results across all files
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    const results: Array<{ path: string; lineNum: number; lineText: string }> = [];

    for (const [path, content] of Object.entries(virtualFiles)) {
      const lines = content.split("\n");
      lines.forEach((line, idx) => {
        if (line.toLowerCase().includes(query)) {
          results.push({
            path,
            lineNum: idx + 1,
            lineText: line.trim(),
          });
        }
      });
    }
    return results.slice(0, 40);
  }, [searchQuery, virtualFiles]);

  // AI Pair Assistant Chat Submit
  const handleSendAiMessage = async () => {
    if (!chatInput.trim() || isAiThinking) return;

    const userText = chatInput.trim();
    setChatInput("");
    setIsAiThinking(true);
    onArenaProgressUpdate?.("PROMPTING_AI", testSummary?.passedCount || 0, testSummary?.totalCount || 8, 65);

    try {
      const res = await fetch("/api/interview/code-comprehension/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId,
          prompt: userText,
          attachedFiles,
          lastTestOutput: testSummary,
          chatHistory: chatHistory.slice(-4),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setChatHistory((prev) => [
          ...prev,
          {
            id: `user-${Date.now()}`,
            role: "user",
            content: userText,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            coachingTag: data.telemetry?.coachingTag,
            promptScore: data.telemetry?.promptSpecificityScore,
          },
          {
            id: `ai-${Date.now()}`,
            role: "assistant",
            content: data.response,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        if (data.telemetry) {
          setPromptLogs((prev) => [...prev, data.telemetry]);
        }
      }
    } catch (err) {
      console.warn("AI assist request failed:", err);
    } finally {
      setIsAiThinking(false);
    }
  };

  // Submit Final Codebase & Root Cause Defense
  const handleFinalSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    onArenaProgressUpdate?.("SUBMITTED", testSummary?.passedCount || 0, testSummary?.totalCount || 8, 90);

    try {
      // 1. Re-run tests including hidden regression tests
      const finalTestRun = await executeVirtualTests(scenarioId, virtualFiles, true);

      // 2. Submit to evaluation route
      const res = await fetch("/api/interview/code-comprehension/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId,
          userId: "guest-demo-user",
          timeSpentSec: scenarioTimeSec - secondsRemaining,
          timeLimitSec: scenarioTimeSec,
          testSummary: finalTestRun,
          diffSummary,
          promptLogs,
          rootCauseExplanation: rootCauseDefenseText,
        }),
      });

      const data = await res.json();
      if (data.success && data.report) {
        setEvaluationReport(data.report);
        setShowSubmitModal(false);
        setTimerActive(false);
        dispatchCopilotUpdate("code-comprehension-submitted");
        onArenaFinished?.(data.report);
      }
    } catch (err) {
      console.warn("Evaluation failed:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const isTimerUrgent = secondsRemaining < 300;
  const isTimerCritical = secondsRemaining < 120;

  const currentFileContent = virtualFiles[activeFile] || "";
  const isCurrentFileReadOnly = activeFile.startsWith("tests/");

  return (
    <div className="flex flex-col h-[calc(100vh-68px)] bg-[#050508] text-zinc-100 font-sans select-none overflow-hidden">
      {/* ─── TOP TACTICAL BAR ─────────────────────────────────────────────── */}
      <header className="shrink-0 h-13 px-4 border-b border-white/[0.08] bg-zinc-950/80 backdrop-blur-xl flex items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/interview"
            className="text-xs font-mono text-zinc-400 hover:text-white transition-colors shrink-0"
          >
            ← Practice
          </Link>
          <span className="text-zinc-600 font-mono">/</span>

          {/* Role Filter Selector */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 hidden lg:inline">
              Role:
            </span>
            <select
              value={selectedRole}
              onChange={(e) => {
                const nextRole = e.target.value;
                setSelectedRole(nextRole);
                const available =
                  nextRole === "all"
                    ? SCENARIO_CATALOG
                    : SCENARIO_CATALOG.filter((s) => s.roleId === nextRole);
                if (available.length > 0 && !available.some((s) => s.id === scenarioId)) {
                  void handleSwitchScenario(available[0].id);
                }
              }}
              disabled={arenaMode || isLoadingScenario}
              className="bg-white/[0.04] border border-white/[0.12] rounded-lg px-2 py-1 text-xs text-zinc-200 font-mono focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.id} value={r.id} className="bg-zinc-950 text-zinc-200">
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <span className="text-zinc-600 font-mono hidden sm:inline">/</span>

          {/* Scenario Selector */}
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 hidden sm:inline">
              Repo:
            </span>
            <div className="relative flex items-center min-w-0">
              <select
                value={scenarioId}
                onChange={(e) => handleSwitchScenario(e.target.value)}
                disabled={arenaMode || isLoadingScenario}
                className="bg-white/[0.04] border border-white/[0.12] rounded-lg px-2.5 py-1 text-xs text-zinc-200 font-mono focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[200px] sm:max-w-[280px] truncate"
              >
                {filteredScenarios.map((s) => (
                  <option key={s.id} value={s.id} className="bg-zinc-950 text-zinc-200">
                    {s.title} ({s.difficulty})
                  </option>
                ))}
              </select>
              {isLoadingScenario && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400 ml-2 shrink-0" />
              )}
            </div>
          </div>

          {/* Domain Badge */}
          <div className="hidden xl:flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.06] text-[10px] font-mono text-zinc-400">
            <span>{currentScenario.domain || "Architecture"}</span>
          </div>
        </div>

        {/* Central Live Telemetry Strip */}
        <div className="flex items-center gap-3">
          {/* Fixed Countdown Timer */}
          <div
            className={`px-3 py-1 rounded-full text-xs font-mono font-bold tabular-nums border flex items-center gap-1.5 transition-colors ${
              isTimerCritical
                ? "bg-rose-500/15 text-rose-300 border-rose-500/40 animate-pulse"
                : isTimerUrgent
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-white/[0.03] text-zinc-300 border-white/[0.08]"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(secondsRemaining)}</span>
          </div>

          {/* Test Status Pill */}
          <div
            className={`px-3 py-1 rounded-full text-xs font-mono font-bold tabular-nums border flex items-center gap-1.5 ${
              testSummary && testSummary.passedCount === testSummary.totalCount
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-amber-500/10 text-amber-300 border-amber-500/25"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {testSummary ? `${testSummary.passedCount}/${testSummary.totalCount} PASSING` : "3/8 PASSING"}
            </span>
          </div>

          {/* AI Collaboration Telemetry Meter */}
          <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-zinc-400 bg-white/[0.02] border border-white/[0.06] px-2.5 py-1 rounded-full">
            <span>
              PROMPTS: <span className="text-zinc-200 font-semibold">{promptLogs.length}</span>
            </span>
            <span>•</span>
            <span>
              FILES TOUCHED:{" "}
              <span className="text-indigo-300 font-semibold">{diffSummary.filesModified.length}</span>
            </span>
            <span>•</span>
            <span>
              PATCH NET:{" "}
              <span className="text-emerald-400 font-semibold">
                +{diffSummary.linesAdded} / -{diffSummary.linesRemoved}
              </span>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunTests}
            disabled={isRunningTests}
            className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.15] text-xs font-mono font-semibold text-zinc-200 transition-all cursor-pointer flex items-center gap-1.5"
            title="Shortcut: Ctrl+Enter"
          >
            {isRunningTests ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-zinc-200" />
                <span>Run Tests</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-mono text-xs font-semibold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>Submit Fix</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ─── MAIN 3-PANEL IDE WORKSPACE ───────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* ─── LEFT PANEL: EXPLORER & GLOBAL SEARCH ───────────────────────── */}
        <div style={{ width: leftWidth }} className="shrink-0 border-r border-white/[0.08] bg-[#050508] flex flex-col overflow-hidden select-none">
          {/* Explorer Tab Bar */}
          <div className="h-9 border-b border-white/[0.08] flex items-center px-2 bg-zinc-950/40 text-xs font-mono">
            <button
              type="button"
              onClick={() => setLeftTab("explorer")}
              className={`flex-1 py-1 text-center font-medium transition-colors cursor-pointer ${
                leftTab === "explorer" ? "text-white border-b-2 border-indigo-500" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Files ({Object.keys(virtualFiles).length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("search")}
              className={`flex-1 py-1 text-center font-medium transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                leftTab === "search" ? "text-white border-b-2 border-indigo-500" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Search className="w-3 h-3" />
              <span>Search</span>
            </button>
          </div>

          {leftTab === "explorer" ? (
            <div className="flex-1 overflow-y-auto p-2 space-y-1 font-mono text-xs">
              {/* Root Readme */}
              {folderTree.root.map((file) => (
                <button
                  key={file}
                  type="button"
                  onClick={() => {
                    setActiveFile(file);
                    if (!openTabs.includes(file)) setOpenTabs((prev) => [...prev, file]);
                  }}
                  className={`w-full text-left px-2 py-1 rounded flex items-center justify-between transition-colors cursor-pointer ${
                    activeFile === file ? "bg-white/[0.1] text-white font-medium" : "text-zinc-400 hover:bg-white/[0.04]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">{file}</span>
                  </span>
                  <span className="text-[10px] text-zinc-600 tabular-nums">
                    {virtualFiles[file]?.split("\n").length}L
                  </span>
                </button>
              ))}

              {/* Folders */}
              {Object.entries(folderTree)
                .filter(([f]) => f !== "root")
                .map(([folder, files]) => {
                  const isOpen = expandedFolders[folder] ?? true;
                  return (
                    <div key={folder} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFolders((prev) => ({ ...prev, [folder]: !isOpen }))
                        }
                        className="w-full text-left px-1.5 py-1 text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        {isOpen ? <FolderOpen className="w-3.5 h-3.5 text-indigo-400" /> : <Folder className="w-3.5 h-3.5 text-indigo-400" />}
                        <span className="truncate">{folder}/</span>
                      </button>

                      {isOpen && (
                        <div className="pl-4 space-y-0.5">
                          {files.map((file) => {
                            const isModified = diffSummary.filesModified.includes(file);
                            const isTest = file.startsWith("tests/");
                            const lineCount = virtualFiles[file]?.split("\n").length || 0;
                            const fileName = file.split("/").pop() || file;
                            return (
                              <button
                                key={file}
                                type="button"
                                onClick={() => {
                                  setActiveFile(file);
                                  if (!openTabs.includes(file)) setOpenTabs((prev) => [...prev, file]);
                                }}
                                className={`w-full text-left px-2 py-1 rounded flex items-center justify-between transition-colors cursor-pointer ${
                                  activeFile === file
                                    ? "bg-white/[0.1] text-white font-medium"
                                    : "text-zinc-400 hover:bg-white/[0.04]"
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  {isTest ? (
                                    <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                                  ) : (
                                    <FileCode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  )}
                                  <span className="truncate">{fileName}</span>
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {isModified && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                                  <span className="text-[10px] text-zinc-600 tabular-nums">{lineCount}L</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ) : (
            /* Global Search Tab (Ctrl+Shift+F) */
            <div className="flex-1 flex flex-col p-2 space-y-2 overflow-hidden">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code (Ctrl+Shift+F)..."
                  className="w-full bg-zinc-950 border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-indigo-500 font-mono"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-300"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-1 font-mono text-xs">
                {searchResults.length > 0 ? (
                  searchResults.map((res, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveFile(res.path);
                        if (!openTabs.includes(res.path)) setOpenTabs((prev) => [...prev, res.path]);
                      }}
                      className="w-full text-left p-1.5 rounded bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.04] space-y-0.5 cursor-pointer"
                    >
                      <div className="text-[10px] text-indigo-400 truncate flex items-center justify-between">
                        <span>{res.path}</span>
                        <span className="text-zinc-500">L{res.lineNum}</span>
                      </div>
                      <div className="text-zinc-300 truncate text-[11px]">{res.lineText}</div>
                    </button>
                  ))
                ) : searchQuery ? (
                  <div className="text-xs text-zinc-500 text-center py-6">No matching symbols found.</div>
                ) : (
                  <div className="text-xs text-zinc-500 text-center py-6">
                    Type a keyword or symbol to search across all {Object.keys(virtualFiles).length} files.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ─── RESIZE DIVIDER: LEFT TO CENTER ─── */}
        <div
          onMouseDown={startDragLeft}
          className="w-1 cursor-col-resize hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors bg-white/[0.04] shrink-0"
          title="Drag to resize explorer"
        />

        {/* ─── CENTER PANEL: CODE EDITOR & TEST/CONSOLE DRAWER ───────────── */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#050508] overflow-hidden">
          {/* Tab Bar */}
          <div className="h-9 border-b border-white/[0.08] bg-zinc-950/40 flex items-center justify-between px-2 overflow-x-auto">
            <div className="flex items-center gap-1 overflow-x-auto">
              {openTabs.map((tab) => {
                const isModified = diffSummary.filesModified.includes(tab);
                const isTest = tab.startsWith("tests/");
                return (
                  <div
                    key={tab}
                    onClick={() => setActiveFile(tab)}
                    className={`h-7 px-3 rounded-t-lg flex items-center gap-2 text-xs font-mono transition-colors cursor-pointer shrink-0 border-t-2 ${
                      activeFile === tab
                        ? "bg-[#050508] border-indigo-500 text-white font-medium"
                        : "border-transparent text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {isTest && <Lock className="w-3 h-3 text-amber-400" />}
                    <span className="truncate max-w-[140px]">{tab.split("/").pop()}</span>
                    {isModified && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    {openTabs.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = openTabs.filter((t) => t !== tab);
                          setOpenTabs(next);
                          if (activeFile === tab && next.length > 0) setActiveFile(next[0]);
                        }}
                        className="text-zinc-600 hover:text-zinc-300 ml-1"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* View Mode Toggle (Code vs Diff) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode(viewMode === "editor" ? "diff" : "editor")}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors cursor-pointer flex items-center gap-1 ${
                  viewMode === "diff"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <FileDiff className="w-3 h-3" />
                <span>{viewMode === "diff" ? "Viewing Diff" : "View My Diff"}</span>
              </button>
            </div>
          </div>

          {/* Read-Only Notice for Test Files */}
          {isCurrentFileReadOnly && (
            <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center gap-2 text-xs font-mono text-amber-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>TEST SUITE LOCKED (READ ONLY): Assertions cannot be modified to pass tests.</span>
            </div>
          )}

          {/* Main Editor Surface */}
          <div className="flex-1 relative flex overflow-hidden">
            {justPassedAll && (
              <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-emerald-500/0 via-emerald-500/20 to-emerald-500/0 border-2 border-emerald-500/60 rounded-lg z-20 transition-all duration-700 animate-pulse" />
            )}
            {viewMode === "editor" ? (
              <div className="flex-1 flex overflow-hidden">
                {/* Line Numbers Gutter */}
                <div className="w-12 bg-zinc-950/70 text-right pr-3 pt-3 select-none text-[12px] font-mono text-zinc-600 border-r border-white/[0.05] overflow-hidden leading-6">
                  {currentFileContent.split("\n").map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>

                {/* Editable Text Surface */}
                <textarea
                  value={currentFileContent}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  onKeyDown={(e) => handleEditorKeyDown(e, currentFileContent, handleCodeChange)}
                  readOnly={isCurrentFileReadOnly}
                  spellCheck={false}
                  className="flex-1 p-3 bg-transparent text-zinc-200 font-mono text-[12px] leading-6 focus:outline-none resize-none overflow-auto whitespace-pre selection:bg-indigo-500/30"
                />
              </div>
            ) : (
              /* Inline Patch Diff Viewer with GitHub/Linear Style Gutter */
              <div className="flex-1 p-4 overflow-auto font-mono text-xs space-y-3">
                <div className="text-zinc-400 text-[11px] uppercase tracking-wider">
                  Modified Files in Your Workspace ({diffSummary.filesModified.length})
                </div>
                {diffSummary.filesModified.length > 0 ? (
                  diffSummary.filesModified.map((path) => (
                    <div key={path} className="rounded-xl border border-white/[0.08] overflow-hidden bg-zinc-950">
                      <div className="px-3 py-1.5 border-b border-white/[0.06] bg-white/[0.02] flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-zinc-200">{path}</span>
                        <span className="text-zinc-400">
                          +{diffSummary.fileDiffs[path]?.linesAdded || 0} / -{diffSummary.fileDiffs[path]?.linesRemoved || 0}
                        </span>
                      </div>
                      <pre className="p-3 text-[11px] leading-relaxed overflow-x-auto whitespace-pre font-mono">
                        {(diffSummary.fileDiffs[path]?.patchText || "").split("\n").map((line, idx) => {
                          const isAdded = line.startsWith("+") && !line.startsWith("+++");
                          const isRemoved = line.startsWith("-") && !line.startsWith("---");
                          return (
                            <div
                              key={idx}
                              className={
                                isAdded
                                  ? "bg-emerald-500/15 text-emerald-300 px-1 -mx-1"
                                  : isRemoved
                                  ? "bg-rose-500/15 text-rose-300 px-1 -mx-1"
                                  : "text-zinc-300"
                              }
                            >
                              {line}
                            </div>
                          );
                        })}
                      </pre>
                    </div>
                  ))
                ) : (
                  <div className="text-zinc-500 py-12 text-center">
                    Zero modifications made yet. Edit a file to view your live diff patch.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ─── RESIZE DIVIDER: DRAWER ─── */}
          {isDrawerOpen && (
            <div
              onMouseDown={startDragDrawer}
              className="h-1 cursor-row-resize hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors bg-white/[0.04] shrink-0"
              title="Drag to resize test drawer"
            />
          )}

          {/* ─── BOTTOM DRAWER: TEST RUNNER & CONSOLE ───────────────────────── */}
          <div
            style={{ height: isDrawerOpen ? drawerHeight : 36 }}
            className="border-t border-white/[0.08] bg-zinc-950 flex flex-col shrink-0 overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="h-9 px-3 border-b border-white/[0.06] flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBottomDrawerTab("tests");
                    setIsDrawerOpen(true);
                  }}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${
                    bottomDrawerTab === "tests" && isDrawerOpen
                      ? "bg-white/[0.08] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Test Results ({testSummary ? `${testSummary.passedCount}/${testSummary.totalCount}` : "3/8"})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBottomDrawerTab("console");
                    setIsDrawerOpen(true);
                  }}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${
                    bottomDrawerTab === "console" && isDrawerOpen
                      ? "bg-white/[0.08] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Console Output ({testSummary?.consoleLogs?.length || 0})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] text-zinc-500 hidden sm:inline">
                  {testSummary ? `Execution: ${testSummary.durationMs}ms` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(!isDrawerOpen)}
                  className="text-zinc-400 hover:text-white p-1"
                >
                  {isDrawerOpen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            {isDrawerOpen && (
              <div className="flex-1 overflow-y-auto p-3 font-mono text-xs">
                {bottomDrawerTab === "tests" ? (
                  <div className="space-y-2">
                    {testSummary?.results?.map((t) => (
                      <div
                        key={t.testId}
                        className={`p-2 rounded-lg border text-xs space-y-1 ${
                          t.passed
                            ? "bg-emerald-500/[0.04] border-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/[0.06] border-rose-500/25 text-rose-300"
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="flex items-center gap-1.5">
                            {t.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>{t.name}</span>
                          </span>
                          <span className="text-[10px] opacity-75">{t.durationMs}ms</span>
                        </div>
                        {t.error && (
                          <div className="text-[11px] text-rose-200 font-mono bg-rose-950/40 p-2 rounded border border-rose-500/20 leading-relaxed overflow-x-auto">
                            {t.error}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  /* Console Logs */
                  <div className="space-y-1 text-zinc-300">
                    {testSummary?.consoleLogs && testSummary.consoleLogs.length > 0 ? (
                      testSummary.consoleLogs.map((log, i) => (
                        <div key={i} className="text-[11px] leading-relaxed">
                          {log}
                        </div>
                      ))
                    ) : (
                      <div className="text-zinc-500 py-6 text-center">No console output logged.</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ─── RESIZE DIVIDER: CENTER TO RIGHT ─── */}
        <div
          onMouseDown={startDragRight}
          className="w-1 cursor-col-resize hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors bg-white/[0.04] shrink-0"
          title="Drag to resize AI assistant"
        />

        {/* ─── RIGHT PANEL: BUILT-IN AI PAIR ASSISTANT ─────────────────────── */}
        <div style={{ width: rightWidth }} className="shrink-0 border-l border-white/[0.08] bg-[#050508] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="h-9 px-3 border-b border-white/[0.08] bg-zinc-950/40 flex items-center justify-between text-xs font-mono">
            <div className="flex items-center gap-1.5 font-semibold text-zinc-200">
              <Bot className="w-3.5 h-3.5 text-indigo-400" />
              <span>AI PAIR ASSISTANT</span>
            </div>
            <span className="text-[10px] text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
              FLUENCY TRACKED
            </span>
          </div>

          {/* Context Attachments Toolbar */}
          <div className="p-2 border-b border-white/[0.06] bg-zinc-950/20 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
              <span>ATTACH REPO CONTEXT:</span>
              <span>{attachedFiles.length} attached</span>
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => {
                  if (!attachedFiles.some((f) => f.path === activeFile)) {
                    setAttachedFiles((prev) => [...prev, { path: activeFile }]);
                  }
                }}
                className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 cursor-pointer"
              >
                + Current: {activeFile.split("/").pop()}
              </button>
              {attachedFiles.map((af) => (
                <span
                  key={af.path}
                  className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1"
                >
                  <span className="truncate max-w-[100px]">{af.path.split("/").pop()}</span>
                  <button
                    type="button"
                    onClick={() => setAttachedFiles((prev) => prev.filter((f) => f.path !== af.path))}
                    className="hover:text-white"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 font-sans text-xs">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`space-y-1 ${
                  msg.role === "user" ? "ml-4" : "mr-4"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>{msg.role === "user" ? "YOU (CANDIDATE)" : "AI PAIR ASSISTANT"}</span>
                  <span>{msg.timestamp}</span>
                </div>

                <div
                  className={`p-3 rounded-xl border leading-relaxed ${
                    msg.role === "user"
                      ? "bg-indigo-500/10 border-indigo-500/25 text-zinc-100"
                      : "bg-zinc-950 border-white/[0.08] text-zinc-200"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {/* Real-Time Coaching Tag Badge */}
                  {msg.coachingTag && (
                    <div className="mt-2 pt-1 border-t border-white/[0.06] flex items-center justify-between text-[9px] font-mono">
                      <span className="text-indigo-400 uppercase tracking-wider font-semibold">
                        Tag: {msg.coachingTag}
                      </span>
                      {typeof msg.promptScore === "number" && (
                        <span className="text-zinc-400">Specificity: {msg.promptScore}/100</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isAiThinking && (
              <div className="p-3 rounded-xl bg-zinc-950 border border-white/[0.08] text-xs text-zinc-400 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                <span>AI Pair Assistant analyzing repository...</span>
              </div>
            )}
          </div>

          {/* Chat Input Bar */}
          <div className="p-2.5 border-t border-white/[0.08] bg-zinc-950/80 space-y-2">
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendAiMessage();
                }
              }}
              placeholder="Ask AI pair assistant... (e.g. 'Why does calculateFeeCents produce drift on $99.99?')"
              rows={3}
              className="w-full bg-[#050508] border border-white/[0.12] rounded-xl p-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-indigo-500 resize-none font-sans"
            />
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-zinc-500">
                Shift+Enter for newline • Enter to send
              </span>
              <button
                type="button"
                onClick={handleSendAiMessage}
                disabled={!chatInput.trim() || isAiThinking}
                className="px-3 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-mono text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
              >
                <span>Send</span>
                <Send className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── TACTICAL 28PX BOTTOM STATUS BAR ───────────────────────────────── */}
      <div className="h-7 shrink-0 border-t border-white/[0.08] bg-[#050508] px-3 flex items-center justify-between text-[11px] font-mono text-zinc-400 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
            <span className="font-semibold uppercase tracking-wider">{currentScenario.id}</span>
            <span className="text-zinc-600">•</span>
            <span className="text-indigo-400 font-medium">{currentScenario.domain}</span>
          </div>
          <span className="text-zinc-700 hidden sm:inline">|</span>
          <div className="hidden sm:flex items-center gap-1 text-zinc-400">
            <span>FILE:</span>
            <span className="text-zinc-200">{activeFile}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {testSummary && (
            <div className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  testSummary.passedCount === testSummary.totalCount && testSummary.totalCount > 0
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span
                className={
                  testSummary.passedCount === testSummary.totalCount && testSummary.totalCount > 0
                    ? "text-emerald-300 font-semibold"
                    : "text-amber-300"
                }
              >
                TESTS: {testSummary.passedCount}/{testSummary.totalCount} PASSED
              </span>
            </div>
          )}
          <span className="text-zinc-700">|</span>
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-indigo-400" />
            <span>AI FLUENCY: <span className="text-zinc-200 font-semibold">{chatHistory.length > 1 ? "88%" : "100%"}</span></span>
          </div>
          <span className="text-zinc-700 hidden sm:inline">|</span>
          <div className="hidden sm:flex items-center gap-1 text-zinc-300">
            <Clock className="w-3 h-3 text-zinc-500" />
            <span className="tabular-nums">{formatTimer(secondsRemaining)}</span>
          </div>
        </div>
      </div>

      {/* ─── SUBMISSION MODAL WITH ROOT-CAUSE DEFENSE ─────────────────────── */}
      {showSubmitModal && !evaluationReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-xl w-full rounded-2xl bg-zinc-950 border border-white/[0.15] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="space-y-0.5">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-400 font-semibold">
                  MANDATORY FINAL DEFENSE
                </span>
                <h3 className="text-base font-bold text-zinc-100">
                  Explain Root Causes & Verification Discipline
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="text-zinc-500 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-zinc-300 leading-relaxed space-y-2">
              <p>
                In top-tier engineering interviews (Google, Meta, Stripe), passing tests alone is only 30% of the bar.
                You must articulate <strong>what broke, why, and how your fix permanently eliminates the defect</strong>.
              </p>
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-[11px] font-mono text-zinc-400 space-y-1">
                <div>• Current Tests Passing: {testSummary?.passedCount || 0}/8</div>
                <div>• Files Modified: {diffSummary.filesModified.join(", ") || "None"}</div>
                <div>• Patch Minimalism: {diffSummary.patchMinimalismScore}/100</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-200">
                Written Root-Cause Defense (2–4 sentences):
              </label>
              <textarea
                value={rootCauseDefenseText}
                onChange={(e) => setRootCauseDefenseText(e.target.value)}
                placeholder="1. Floating-point drift in money.ts was caused by... 2. Idempotency collision happened because buildKey omitted tenantId... 3. Webhook retry erroneously mutated status back to PENDING..."
                rows={4}
                className="w-full bg-[#050508] border border-white/[0.12] rounded-xl p-3 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-indigo-500 resize-none font-sans"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-mono text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel & Keep Editing
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting || rootCauseDefenseText.trim().length < 10}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-mono text-xs font-semibold transition-all cursor-pointer shadow-lg flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>Grading Submission...</span>
                  </>
                ) : (
                  <>
                    <span>Submit for Final Grading</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── POST-SUBMISSION DIAGNOSTIC REPORT & GROUND-TRUTH REVEAL ──────── */}
      {evaluationReport && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-4xl w-full my-8 rounded-2xl bg-zinc-950 border border-white/[0.15] p-6 space-y-6 shadow-2xl">
            {/* Report Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-300 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Codebase Comprehension Lab Diagnostic Report</span>
                </div>
                <h2 className="text-xl font-bold text-zinc-100">
                  {currentScenario.title} Evaluation
                </h2>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-mono uppercase text-zinc-400">Overall Score</div>
                <div
                  className={`text-2xl font-mono font-bold tabular-nums ${
                    evaluationReport.scorecard.overallScore >= 80
                      ? "text-emerald-400"
                      : evaluationReport.scorecard.overallScore >= 60
                      ? "text-amber-400"
                      : "text-rose-400"
                  }`}
                >
                  {evaluationReport.scorecard.overallScore}/100
                </div>
              </div>
            </div>

            {/* Qualitative Assessment */}
            <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs text-zinc-300 leading-relaxed font-sans">
              {evaluationReport.qualitativeSummary}
            </div>

            {/* 5-Pillar Bento Scorecard */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono text-center">
              {[
                { label: "Test Correctness", score: evaluationReport.scorecard.testCorrectness },
                { label: "Patch Minimalism", score: evaluationReport.scorecard.rootCausePrecision },
                { label: "AI Fluency", score: evaluationReport.scorecard.aiFluency },
                { label: "Verification", score: evaluationReport.scorecard.verificationDiscipline },
                { label: "Root-Cause Defense", score: evaluationReport.scorecard.writtenExplanation },
              ].map((p, i) => (
                <div key={i} className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1">
                  <div className="text-[10px] text-zinc-400 uppercase tracking-wider">{p.label}</div>
                  <div className="text-base font-bold text-zinc-100 tabular-nums">{p.score}%</div>
                </div>
              ))}
            </div>

            {/* ─── AGENT UPDATED YOUR STUDY PLAN ─── */}
            {evaluationReport.studyPlanUpdates && (
              <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-500/[0.08] via-zinc-950/80 to-zinc-950 p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between flex-wrap gap-2 border-b border-indigo-500/20 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                      <Bot className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-400 font-semibold">
                        CLOSED-LOOP AGENTIC REMEDIATION
                      </div>
                      <h3 className="text-sm font-bold text-zinc-100">
                        Agent Updated Your Adaptive Study Plan ({evaluationReport.studyPlanUpdates.addedCount} Tasks Queued)
                      </h3>
                    </div>
                  </div>
                  <Link
                    href="/readiness"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-200 text-xs font-mono font-medium transition-colors cursor-pointer"
                  >
                    <span>View Full Adaptive Study Plan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* LangGraph Agent Trace Steps */}
                {evaluationReport.studyPlanUpdates.agentTraceSteps &&
                  evaluationReport.studyPlanUpdates.agentTraceSteps.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-indigo-400" />
                        <span>Agent Execution Trace (LangGraph Supervisor)</span>
                      </div>
                      <div className="rounded-xl bg-black/40 border border-white/[0.06] p-2.5 space-y-2 font-mono text-xs">
                        {evaluationReport.studyPlanUpdates.agentTraceSteps.map((step, sIdx) => {
                          const verbColor =
                            step.verb === "READ"
                              ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                              : step.verb === "DIFF"
                              ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                              : step.verb === "MATCH"
                              ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                              : step.verb === "QUEUE"
                              ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
                              : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";

                          return (
                            <div
                              key={sIdx}
                              className="flex items-start justify-between gap-3 text-[11px] pb-1.5 border-b border-white/[0.04] last:border-b-0 last:pb-0"
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <span className="text-zinc-500 tabular-nums">
                                  #{String(step.stepIndex).padStart(2, "0")}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${verbColor}`}
                                >
                                  {step.verb}
                                </span>
                                <span className="text-zinc-300 font-semibold">{step.target}</span>
                                <span className="text-zinc-400 truncate max-w-md">{step.detail}</span>
                              </div>
                              <span className="text-zinc-500 tabular-nums text-[10px] shrink-0">
                                {step.latencyMs}ms
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Added Remediation Tasks Grid */}
                {evaluationReport.studyPlanUpdates.addedTasks &&
                  evaluationReport.studyPlanUpdates.addedTasks.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <Layers className="w-3 h-3 text-indigo-400" />
                        <span>Active Remediation Drills Added to Queue</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {evaluationReport.studyPlanUpdates.addedTasks.map((task) => (
                          <div
                            key={task.id}
                            className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.07] hover:border-white/[0.15] transition-colors space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                                      task.priority === "critical"
                                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                        : task.priority === "high"
                                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                        : "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                  <span className="text-[10px] font-mono text-zinc-500 uppercase">
                                    {task.skillTag || task.taskType}
                                  </span>
                                </div>
                                <h4 className="text-xs font-semibold text-zinc-100">{task.title}</h4>
                              </div>
                              <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                                {task.estimatedMin}m
                              </span>
                            </div>

                            <p className="text-[11px] text-zinc-400 leading-relaxed line-clamp-2">
                              {task.description}
                            </p>

                            {task.agentRationale && (
                              <div className="p-2 rounded-lg bg-indigo-500/[0.06] border border-indigo-500/15 text-[10px] text-indigo-300 font-mono">
                                <span className="font-semibold text-indigo-200">Rationale: </span>
                                {task.agentRationale}
                              </div>
                            )}

                            <div className="pt-1 flex items-center justify-between">
                              <span className="text-[10px] font-mono text-zinc-500">
                                Target: {task.sourceMeta?.scenarioTitle || task.skillTag || "Core"}
                              </span>
                              <Link
                                href={task.deepLinkRoute || "/readiness"}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-mono text-white transition-colors cursor-pointer"
                              >
                                <span>Launch Drill</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Bug-by-Bug Ground-Truth Reveal */}
            <div className="space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-indigo-400" />
                <span>Bug-by-Bug Ground-Truth Defect Reveal ({evaluationReport.bugReveals.length})</span>
              </div>

              <div className="space-y-2.5">
                {evaluationReport.bugReveals.map((rev) => (
                  <div
                    key={rev.bug.id}
                    className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.01] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-semibold text-zinc-200 flex items-center gap-2">
                        <span>{rev.bug.title}</span>
                        <span className="text-[10px] font-mono text-zinc-500 font-normal">
                          ({rev.bug.targetFile})
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          rev.verdict === "FOUND & EXPLAINED"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : rev.verdict === "FIXED / WEAK EXPLANATION"
                            ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                            : rev.verdict === "PARTIAL / SYMPTOM FIX"
                            ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {rev.verdict}
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-400 leading-relaxed font-sans">
                      <span className="font-semibold text-zinc-300">Root Cause: </span>
                      {rev.bug.rootCauseSummary}
                    </p>

                    {/* Reference Patch Diff Viewer */}
                    <div className="rounded-lg bg-black/60 border border-white/[0.06] p-2.5 font-mono text-[10px] overflow-x-auto">
                      <div className="text-zinc-500 mb-1">Staff Reference Patch:</div>
                      <pre className="text-emerald-300 whitespace-pre">{rev.bug.referencePatchDiff}</pre>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Close & Action Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08] flex-wrap gap-3">
              <span className="text-xs text-zinc-500 font-mono">
                BKT Mastery & Episodic Memory automatically synchronized.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/interview"
                  className="px-4 py-2 rounded-xl bg-white text-zinc-950 font-mono text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer shadow-sm"
                >
                  Return to Interview Hub
                </Link>
                <button
                  type="button"
                  onClick={() => setEvaluationReport(null)}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] text-zinc-300 font-mono text-xs hover:text-white cursor-pointer"
                >
                  Review My Code
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
