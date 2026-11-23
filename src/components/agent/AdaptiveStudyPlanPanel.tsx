"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Sparkles,
  Bot,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Circle,
  ExternalLink,
  Flame,
  Layers,
  RefreshCw,
  Plus,
  Trash2,
  SlidersHorizontal,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import type {
  StudyPlanTask,
  StudyPlanStats,
  StudyPlanTaskPriority,
} from "@/types/study-plan";
import { motion, AnimatePresence } from "framer-motion";

interface AdaptiveStudyPlanPanelProps {
  userId?: string;
  roleFilter?: string;
  compact?: boolean;
  className?: string;
  onLaunchTask?: (task: StudyPlanTask) => void;
}

export function AdaptiveStudyPlanPanel({
  userId = "guest-demo-user",
  roleFilter,
  compact = false,
  className = "",
  onLaunchTask,
}: AdaptiveStudyPlanPanelProps) {
  const [tasks, setTasks] = useState<StudyPlanTask[]>([]);
  const [stats, setStats] = useState<StudyPlanStats | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "critical" | "code_lab" | "completed">("all");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>("");
  const [newSkillTag, setNewSkillTag] = useState<string>("");
  const [newPriority, setNewPriority] = useState<StudyPlanTaskPriority>("high");
  const [newEstimatedMin, setNewEstimatedMin] = useState<number>(20);

  // Load study plan tasks
  const fetchTasks = async (showRefreshSpinner = false) => {
    if (showRefreshSpinner) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const res = await fetch(`/api/study-plan?userId=${encodeURIComponent(userId)}`);
      const data = await res.json();
      if (data.success) {
        setTasks(data.tasks || []);
        setStats(data.stats || null);
      }
    } catch (err) {
      console.error("[AdaptiveStudyPlanPanel] Fetch failed:", err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [userId]);

  // Toggle task status
  const handleToggleStatus = async (task: StudyPlanTask) => {
    const nextStatus = task.status === "completed" ? "pending" : "completed";
    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus, completedAt: nextStatus === "completed" ? new Date().toISOString() : undefined } : t))
    );

    try {
      await fetch("/api/study-plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          taskId: task.id,
          status: nextStatus,
        }),
      });
      // Refresh stats quietly
      fetchTasks(true);
    } catch (err) {
      console.error("[AdaptiveStudyPlanPanel] Status toggle failed:", err);
      // Revert on network failure
      fetchTasks();
    }
  };

  // Delete task
  const handleDeleteTask = async (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    try {
      await fetch(`/api/study-plan?userId=${encodeURIComponent(userId)}&taskId=${encodeURIComponent(taskId)}`, {
        method: "DELETE",
      });
      fetchTasks(true);
    } catch (err) {
      console.error("[AdaptiveStudyPlanPanel] Delete failed:", err);
    }
  };

  // Create manual task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      const res = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          title: newTitle.trim(),
          description: `User-defined study goal for ${newSkillTag || "Technical Mastery"}.`,
          roleId: roleFilter || "backend-engineer",
          skillTag: newSkillTag.trim() || "General Readiness",
          priority: newPriority,
          source: "manual",
          taskType: "concept_drill",
          estimatedMin: newEstimatedMin,
          dueInDays: 3,
          deepLinkRoute: "/interview/code-comprehension",
          successCriteria: "Complete targeted review and verify mastery.",
          addedByAgent: false,
        }),
      });
      const data = await res.json();
      if (data.success && data.task) {
        setTasks((prev) => [data.task, ...prev]);
        setShowAddModal(false);
        setNewTitle("");
        setNewSkillTag("");
      }
    } catch (err) {
      console.error("[AdaptiveStudyPlanPanel] Create failed:", err);
    }
  };

  // Filter tasks based on active tab and optional role filter
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (roleFilter && t.roleId && t.roleId !== roleFilter) {
        // Allow cross-role if specified or ignore
      }
      if (activeTab === "critical") return t.priority === "critical" && t.status !== "completed";
      if (activeTab === "code_lab") return t.source === "code_comprehension" && t.status !== "completed";
      if (activeTab === "completed") return t.status === "completed";
      return t.status !== "completed";
    });
  }, [tasks, activeTab, roleFilter]);

  const criticalCount = tasks.filter((t) => t.priority === "critical" && t.status !== "completed").length;
  const codeLabCount = tasks.filter((t) => t.source === "code_comprehension" && t.status !== "completed").length;
  const completedCount = tasks.filter((t) => t.status === "completed").length;

  return (
    <div
      className={`relative rounded-2xl border border-white/[0.08] bg-zinc-950/70 p-5 backdrop-blur-xl shadow-[0_4px_30px_rgba(0,0,0,0.5)] ${className}`}
    >
      {/* Specular Top Border Shimmer */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 shadow-[0_0_15px_-3px_rgba(99,102,241,0.3)]">
            <Bot className="h-5 w-5 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-400">
                LangGraph Supervisor Active
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Adaptive Loop
              </span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-white">
              Autonomous Adaptive Study Plan
            </h2>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchTasks(true)}
            disabled={isRefreshing}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/60 px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
            title="Re-sync with Career Supervisor & Episodic Memory"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-indigo-400" : ""}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-600/30 px-3 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-600/50 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Drill</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      {stats && !compact && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.06] bg-zinc-900/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Active Interventions
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-white tabular-nums">
                {stats.pendingTasks}
              </span>
              <span className="text-[11px] text-zinc-400">queued</span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-zinc-900/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-rose-400">
              Critical Blocker Gaps
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-rose-300 tabular-nums">
                {stats.criticalTasks}
              </span>
              <span className="text-[11px] text-zinc-400">immediate</span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-zinc-900/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Est. Study Hours
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-indigo-300 tabular-nums">
                {stats.estimatedHoursRemaining}h
              </span>
              <span className="text-[11px] text-zinc-400">to mastery</span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-zinc-900/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
              Completion Rate
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-emerald-300 tabular-nums">
                {stats.completionRate}%
              </span>
              <span className="text-[11px] text-zinc-400">{stats.completedTasks} done</span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setActiveTab("all")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-all ${
            activeTab === "all"
              ? "border border-white/20 bg-white/10 font-semibold text-white shadow-sm"
              : "border border-transparent text-zinc-400 hover:border-white/10 hover:text-zinc-200"
          }`}
        >
          <span>All Tasks</span>
          <span className="rounded-full bg-white/10 px-1.5 py-0.2 text-[10px] tabular-nums text-zinc-300">
            {tasks.filter((t) => t.status !== "completed").length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("critical")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-all ${
            activeTab === "critical"
              ? "border border-rose-500/40 bg-rose-500/15 font-semibold text-rose-200 shadow-sm"
              : "border border-transparent text-zinc-400 hover:border-white/10 hover:text-zinc-200"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
          <span>Critical Gaps</span>
          <span className="rounded-full bg-rose-500/20 px-1.5 py-0.2 text-[10px] tabular-nums text-rose-300">
            {criticalCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("code_lab")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-all ${
            activeTab === "code_lab"
              ? "border border-purple-500/40 bg-purple-500/15 font-semibold text-purple-200 shadow-sm"
              : "border border-transparent text-zinc-400 hover:border-white/10 hover:text-zinc-200"
          }`}
        >
          <Layers className="h-3.5 w-3.5 text-purple-400" />
          <span>Code Lab Defects</span>
          <span className="rounded-full bg-purple-500/20 px-1.5 py-0.2 text-[10px] tabular-nums text-purple-300">
            {codeLabCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("completed")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-all ${
            activeTab === "completed"
              ? "border border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-200 shadow-sm"
              : "border border-transparent text-zinc-400 hover:border-white/10 hover:text-zinc-200"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>Completed</span>
          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[10px] tabular-nums text-emerald-300">
            {completedCount}
          </span>
        </button>
      </div>

      {/* Task List */}
      <div className="mt-4 space-y-2.5">
        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <RefreshCw className="h-6 w-6 animate-spin text-indigo-400" />
            <span className="ml-2 font-mono text-xs text-zinc-400 uppercase tracking-widest">
              Consulting Supervisor Knowledge Graph...
            </span>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400/80" />
            <p className="mt-2 text-sm font-medium text-white">
              {activeTab === "completed" ? "No completed tasks yet" : "Zero Critical Study Plan Blockers"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {activeTab === "completed"
                ? "Check off tasks as you finish drills to populate your completion record."
                : "All diagnosed code comprehension and interview gaps have been resolved."}
            </p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {filteredTasks.map((task) => {
              const isCompleted = task.status === "completed";
              return (
                <motion.div
                  key={task.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className={`group relative rounded-xl border transition-all duration-200 ${
                    isCompleted
                      ? "border-white/[0.04] bg-zinc-950/40 opacity-60 border-l-4 border-l-zinc-700"
                      : task.priority === "critical"
                      ? "border-rose-500/30 bg-rose-500/[0.04] hover:border-rose-500/50 hover:shadow-[0_0_20px_-5px_rgba(244,63,94,0.2)] border-l-4 border-l-rose-500"
                      : task.priority === "high"
                      ? "border-amber-500/25 bg-amber-500/[0.03] hover:border-amber-500/40 border-l-4 border-l-amber-500"
                      : "border-white/[0.08] bg-zinc-900/40 hover:border-white/20 hover:bg-zinc-900/70 border-l-4 border-l-indigo-500"
                  } p-3.5`}
                >
                  <div className="flex items-start gap-3">
                  {/* Status Toggle Button */}
                  <button
                    onClick={() => handleToggleStatus(task)}
                    className="mt-0.5 text-zinc-400 transition-colors hover:text-emerald-400"
                    title={isCompleted ? "Mark incomplete" : "Mark completed"}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 text-zinc-500 group-hover:text-zinc-300" />
                    )}
                  </button>

                  {/* Task Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Priority Badge */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                          task.priority === "critical"
                            ? "border border-rose-500/30 bg-rose-500/10 text-rose-300"
                            : task.priority === "high"
                            ? "border border-amber-500/30 bg-amber-500/10 text-amber-300"
                            : "border border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                        }`}
                      >
                        {task.priority === "critical" && (
                          <span className="h-1 w-1 rounded-full bg-rose-400 animate-ping" />
                        )}
                        {task.priority}
                      </span>

                      {/* Source Badge */}
                      <span className="rounded-md border border-white/[0.08] bg-zinc-800/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-300">
                        {task.source === "code_comprehension"
                          ? "Code Lab Defect"
                          : task.source === "interview_bluff"
                          ? "Interview Bluff"
                          : task.source === "system_design_spof"
                          ? "Design SPOF"
                          : "Drill"}
                      </span>

                      {/* Skill Tag */}
                      <span className="rounded-md border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-indigo-300">
                        {task.skillTag}
                      </span>

                      {/* Estimated Duration */}
                      <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {task.estimatedMin}m
                      </span>
                    </div>

                    {/* Title */}
                    <h3
                      className={`mt-1.5 text-sm font-medium tracking-tight ${
                        isCompleted ? "line-through text-zinc-400" : "text-white"
                      }`}
                    >
                      {task.title}
                    </h3>

                    {/* Description */}
                    {task.description && (
                      <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                        {task.description}
                      </p>
                    )}

                    {/* Agent Rationale Callout */}
                    {task.agentRationale && !isCompleted && (
                      <div className="mt-2.5 rounded-lg border border-indigo-500/20 bg-indigo-500/[0.04] p-2 flex items-start gap-2">
                        <Bot className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-indigo-200/90 leading-relaxed font-sans">
                          {task.agentRationale}
                        </p>
                      </div>
                    )}

                    {/* Footer Actions */}
                    <div className="mt-3 flex items-center justify-between border-t border-white/[0.04] pt-2.5">
                      <span className="font-mono text-[10px] text-zinc-400">
                        Target: {task.successCriteria || "Pass test assertions"}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDeleteTask(task.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-zinc-400 hover:text-rose-400"
                          title="Dismiss drill"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        {task.deepLinkRoute && (
                          <Link
                            href={task.deepLinkRoute}
                            onClick={() => onLaunchTask?.(task)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-zinc-800/80 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white transition-colors hover:border-white/20 hover:bg-zinc-700"
                          >
                            <span>Launch Drill</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      )}
      </div>

      {/* Manual Add Task Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.12] bg-zinc-950 p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-white">
              Add Adaptive Study Drill
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Create a targeted learning mission synced with your career graph.
            </p>

            <form onSubmit={handleCreateTask} className="mt-4 space-y-3">
              <div>
                <label className="font-mono text-[10px] uppercase text-zinc-400">
                  Topic / Task Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Distributed Consensus & Raft Elections"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-mono text-[10px] uppercase text-zinc-400">
                  Skill Tag
                </label>
                <input
                  type="text"
                  value={newSkillTag}
                  onChange={(e) => setNewSkillTag(e.target.value)}
                  placeholder="e.g. Distributed Systems"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-[10px] uppercase text-zinc-400">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as StudyPlanTaskPriority)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                  </select>
                </div>

                <div>
                  <label className="font-mono text-[10px] uppercase text-zinc-400">
                    Est. Minutes
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={newEstimatedMin}
                    onChange={(e) => setNewEstimatedMin(parseInt(e.target.value, 10) || 15)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  Add to Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdaptiveStudyPlanPanel;
