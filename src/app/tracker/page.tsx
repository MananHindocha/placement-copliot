"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import JobImportModal from "@/components/tracker/JobImportModal";
import { motion, AnimatePresence } from "framer-motion";
import {
  getApplications,
  updateApplicationStatus,
  addApplication,
  deleteApplication,
  updateApplication,
  scoutAndSeedPipeline,
} from "@/lib/services/applications.service";
import type { KanbanCard, KanbanStatus, Job } from "@/types";
import {
  Plus,
  Search,
  Filter,
  Loader2,
  Calendar,
  Clock,
  ExternalLink,
  Trash2,
  X,
  Sparkles,
  LayoutGrid,
  List,
  CheckCircle2,
  Building,
  Send,
  Briefcase,
  Award,
  Zap,
  Bot,
  FileText,
  Target,
  Brain,
  AlertTriangle,
  BookOpen,
  ArrowRight,
} from "lucide-react";
import { clsx } from "clsx";
import { useAgent } from "@/context/AgentProvider";
import CompanyWarRoomModal from "@/components/agent/CompanyWarRoomModal";
import { dispatchReactiveAgentTrigger } from "@/lib/storage-sync";

// ─── Stage Definitions ────────────────────────────────────────────────────────

interface StageConfig {
  id: string;
  label: string;
  statuses: KanbanStatus[];
  defaultStatus: KanbanStatus;
  accentColor: string;
  badgeVariant: "slate" | "indigo" | "amber" | "emerald" | "rose" | "violet";
}

const FOUR_STAGES: StageConfig[] = [
  {
    id: "wishlist",
    label: "Interested",
    statuses: ["Wishlist"],
    defaultStatus: "Wishlist",
    accentColor: "border-t-[#3F3F46]",
    badgeVariant: "slate",
  },
  {
    id: "applied",
    label: "Applied",
    statuses: ["Applied"],
    defaultStatus: "Applied",
    accentColor: "border-t-[#38BDF8]",
    badgeVariant: "indigo",
  },
  {
    id: "interviewing",
    label: "Technical Interview",
    statuses: ["Phone Screen", "Interview"],
    defaultStatus: "Interview",
    accentColor: "border-t-amber-500/75",
    badgeVariant: "amber",
  },
  {
    id: "decision",
    label: "Offer Received",
    statuses: ["Offer", "Rejected"],
    defaultStatus: "Offer",
    accentColor: "border-t-emerald-500/75",
    badgeVariant: "emerald",
  },
];

const SIX_STAGES: StageConfig[] = [
  {
    id: "Wishlist",
    label: "Interested",
    statuses: ["Wishlist"],
    defaultStatus: "Wishlist",
    accentColor: "border-t-[#3F3F46]",
    badgeVariant: "slate",
  },
  {
    id: "Applied",
    label: "Applied",
    statuses: ["Applied"],
    defaultStatus: "Applied",
    accentColor: "border-t-[#38BDF8]",
    badgeVariant: "indigo",
  },
  {
    id: "Phone Screen",
    label: "Online Test",
    statuses: ["Phone Screen"],
    defaultStatus: "Phone Screen",
    accentColor: "border-t-[#A78BFA]",
    badgeVariant: "violet",
  },
  {
    id: "Interview",
    label: "Technical Interview",
    statuses: ["Interview"],
    defaultStatus: "Interview",
    accentColor: "border-t-amber-500/75",
    badgeVariant: "amber",
  },
  {
    id: "Offer",
    label: "Offer Received",
    statuses: ["Offer"],
    defaultStatus: "Offer",
    accentColor: "border-t-emerald-500/75",
    badgeVariant: "emerald",
  },
  {
    id: "Rejected",
    label: "Rejected",
    statuses: ["Rejected"],
    defaultStatus: "Rejected",
    accentColor: "border-t-rose-500/75",
    badgeVariant: "rose",
  },
];

const STATUS_DISPLAY_LABEL: Record<string, string> = {
  Wishlist: "Interested",
  Applied: "Applied",
  "Phone Screen": "Online Test",
  "OA / Screening": "Online Test",
  Interview: "Technical Interview",
  "Technical Round": "Technical Interview",
  "HR Round": "HR Interview",
  Offer: "Offer Received",
  Rejected: "Rejected",
};

const ALL_STATUSES: KanbanStatus[] = [
  "Wishlist",
  "Applied",
  "Phone Screen",
  "Interview",
  "Offer",
  "Rejected",
];

const STATUS_PILL_COLOR: Record<KanbanStatus, string> = {
  Wishlist: "text-[#A1A1AA] bg-[#0A0A0A] border-[#1D1D1D]",
  Applied: "text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/25",
  "Phone Screen": "text-[#A78BFA] bg-[#A78BFA]/10 border-[#A78BFA]/25",
  Interview: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
  Offer: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
  Rejected: "text-[#F43F5E] bg-[#F43F5E]/10 border-[#F43F5E]/25",
};

const PRIORITY_COLOR: Record<string, string> = {
  high: "text-[#F43F5E] bg-[#F43F5E]/10 border-[#F43F5E]/25",
  medium: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
  low: "text-[#71717A] bg-[#121212] border-[#1D1D1D]",
};

export default function TrackerPage() {
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // View Controls
  const [viewDensity, setViewDensity] = useState<"compact" | "detailed">("compact");
  const [layoutMode, setLayoutMode] = useState<"board" | "table">("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "high" | "medium" | "low">("all");

  // Interaction State
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<KanbanCard | null>(null);
  const [showJobImportModal, setShowJobImportModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [warRoomCard, setWarRoomCard] = useState<KanbanCard | null>(null);
  const [synthesizingCardIds, setSynthesizingCardIds] = useState<Set<string>>(new Set());
  const [readyPrepPackCardIds, setReadyPrepPackCardIds] = useState<Set<string>>(new Set());

  const router = useRouter();
  const { triggerAgent, openProbeModal } = useAgent();

  const handlePracticeInterview = (card: KanbanCard) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(
        "copilot_interview_handoff",
        JSON.stringify({
          company: card.company,
          title: card.title,
          jobDescription:
            card.notes ||
            `Role at ${card.company} for ${card.title}. Next step: ${card.nextStep || card.status}`,
          skills: card.skills || [],
        })
      );
    }
    router.push("/interview");
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const loadCards = () => {
    setLoading(true);
    setError(null);
    getApplications()
      .then((data) => {
        setCards(data || []);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load applications.");
        setLoading(false);
      });
  };

  const handleAutoScoutAndSeed = async () => {
    try {
      setLoading(true);
      const seeded = await scoutAndSeedPipeline();
      setCards(seeded);
      showToast("Found top matching jobs for your skills!");
      triggerAgent({
        triggerType: "USER_GOAL_SUBMITTED",
        entityId: "pipeline-seed",
        goalPrompt: "Evaluate student Career Digital Twin skills against active placement opportunities and seed 4 high-match target roles into the Kanban tracker.",
        autoOpenDrawer: true,
      }).catch(console.error);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to seed matched roles.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    getApplications()
      .then((data) => {
        if (!isMounted) return;
        if (data && data.length > 0) {
          setCards(data);
        } else {
          setCards([]);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Failed to load applications.");
        setLoading(false);
      });

    const handleUpdate = () => {
      getApplications().then((data) => {
        if (isMounted && data) setCards(data);
      });
    };

    window.addEventListener("copilot-data-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    window.addEventListener("agent-state-mutated", handleUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener("copilot-data-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      window.removeEventListener("agent-state-mutated", handleUpdate);
    };
  }, []);

  // ─── Drag and Drop Handlers ───────────────────────────────────────────────

  const handleDragStart = (e: React.DragEvent, cardId: string) => {
    e.dataTransfer.setData("text/plain", cardId);
    setDraggedCardId(cardId);
  };

  const handleDragOver = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    setActiveDropZone(stageId);
  };

  const handleDragLeave = () => {
    setActiveDropZone(null);
  };

  const handleDrop = async (e: React.DragEvent, targetStatus: KanbanStatus) => {
    e.preventDefault();
    setActiveDropZone(null);
    const cardId = e.dataTransfer.getData("text/plain") || draggedCardId;
    setDraggedCardId(null);

    if (!cardId) return;

    const currentCard = cards.find((c) => c.id === cardId);
    if (!currentCard || currentCard.status === targetStatus) return;

    // Optimistic UI update
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status: targetStatus } : c))
    );

    try {
      await updateApplicationStatus(cardId, targetStatus);
      showToast(`Moved ${currentCard.company} to ${targetStatus}`);

      // If moving to an active interview or screening round, trigger the agent prep workflow
      if (targetStatus === "Interview" || targetStatus === "Phone Screen") {
        dispatchReactiveAgentTrigger({
          type: "JOB_MOVED_TO_INTERVIEW",
          company: currentCard.company,
          role: currentCard.title,
          jobId: currentCard.id,
        });

        setSynthesizingCardIds((prev) => new Set(prev).add(cardId));
        setTimeout(() => {
          setSynthesizingCardIds((prev) => {
            const next = new Set(prev);
            next.delete(cardId);
            return next;
          });
          setReadyPrepPackCardIds((prev) => new Set(prev).add(cardId));
        }, 1500);

        triggerAgent({
          triggerType: "KANBAN_MOVED_TO_INTERVIEW",
          entityId: cardId,
          goalPrompt: `Application for ${currentCard.company} (${currentCard.title}) moved to ${targetStatus}. Analyze required technical skills, detect gaps in my digital twin, and inject a tailored 3-day readiness sprint.`,
          autoOpenDrawer: false,
        }).catch(console.error);
      }
    } catch (err: unknown) {
      loadCards();
      setError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleStatusChange = async (cardId: string, newStat: KanbanStatus) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card || card.status === newStat) return;

    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status: newStat } : c))
    );

    try {
      await updateApplicationStatus(cardId, newStat);
      showToast(`Updated to ${newStat}`);
      if (selectedCard?.id === cardId) {
        setSelectedCard((prev) => (prev ? { ...prev, status: newStat } : null));
      }

      if (newStat === "Interview" || newStat === "Phone Screen") {
        dispatchReactiveAgentTrigger({
          type: "JOB_MOVED_TO_INTERVIEW",
          company: card.company,
          role: card.title,
          jobId: card.id,
        });

        setSynthesizingCardIds((prev) => new Set(prev).add(cardId));
        setTimeout(() => {
          setSynthesizingCardIds((prev) => {
            const next = new Set(prev);
            next.delete(cardId);
            return next;
          });
          setReadyPrepPackCardIds((prev) => new Set(prev).add(cardId));
        }, 1500);

        triggerAgent({
          triggerType: "KANBAN_MOVED_TO_INTERVIEW",
          entityId: cardId,
          goalPrompt: `Application for ${card.company} (${card.title}) moved to ${newStat}. Analyze required technical skills, detect gaps in my digital twin, and inject a tailored 3-day readiness sprint.`,
          autoOpenDrawer: false,
        }).catch(console.error);
      }
    } catch {
      loadCards();
    }
  };

  // ─── Add Job From API Import Modal ────────────────────────────────────────

  const handleAddJobFromApi = async (job: Job) => {
    const newApp: Omit<KanbanCard, "id"> = {
      company: job.company,
      title: job.title,
      logo: job.logo && !job.logo.startsWith("http") ? job.logo : job.company.slice(0, 2).toUpperCase(),
      companyLogo: job.logo && job.logo.startsWith("http") ? job.logo : undefined,
      status: "Wishlist",
      priority: "medium",
      matchScore: job.matchScore > 0 ? job.matchScore : 0,
      salary: job.salaryRange || (job.salary && job.salary !== "Competitive" ? job.salary : undefined),
      url: job.applyUrl || undefined,
      sourceUrl: job.sourceUrl || undefined,
      location: job.location || undefined,
      source: job.source,
      externalJobId: job.externalId || job.id,
      jobType: job.type !== "Unspecified" ? job.type : undefined,
      postedDate: job.postedDateLabel || job.posted || undefined,
      closingDate: job.closingDate || undefined,
      deadlineProvenance: job.deadlineProvenance || "unknown",
      notes: job.attributionLabel
        ? `Discovered via ${job.attributionLabel}.`
        : job.description
        ? job.description.slice(0, 300)
        : undefined,
    };

    try {
      const created = await addApplication(newApp);
      setCards((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      showToast(`Added ${job.company} (${job.title}) to Wishlist`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add job to tracker.");
    }
  };

  const handleDeleteCard = async (id: string) => {
    const card = cards.find((c) => c.id === id);
    setCards((prev) => prev.filter((c) => c.id !== id));
    if (selectedCard?.id === id) setSelectedCard(null);

    try {
      await deleteApplication(id);
      showToast(`Removed application for ${card?.company || "company"}`);
    } catch {
      loadCards();
    }
  };

  // ─── Filtered Cards ────────────────────────────────────────────────────────

  const filteredCards = cards.filter((c) => {
    const matchesSearch =
      !searchQuery ||
      c.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPriority =
      priorityFilter === "all" || c.priority === priorityFilter;
    return matchesSearch && matchesPriority;
  });

  const activeStages = viewDensity === "compact" ? FOUR_STAGES : SIX_STAGES;

  return (
    <div className="space-y-6 max-w-full pb-12">
      <title>My Applications</title>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="rounded-xl border border-[#292929] bg-[#0D0D0D] p-3.5 flex items-center gap-2 text-xs text-[#F5F5F5]">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          {toastMessage}
        </div>
      )}

      {/* Error state */}
      {error && (
        <ErrorBanner
          title="Application Pipeline Alert"
          message={error}
          onRetry={loadCards}
        />
      )}

      {/* Controls & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
              Autonomous Pipeline &amp; Application Kanban
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-codeai-gradient flex items-center gap-2.5">
            <span>My Applications</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-mono font-semibold bg-white/[0.04] text-zinc-300 border border-white/[0.08] tabular-nums">
              {cards.length} Tracked
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1 leading-relaxed">
            Import real job listings into Wishlist, then drag and drop cards to track your interview pipeline.
          </p>
        </div>

        {/* View Switchers & Action Button */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowJobImportModal(true)}
            className="gap-1.5 text-xs rounded-full bg-white text-zinc-950 hover:bg-zinc-200 font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Application</span>
          </Button>

          <button
            type="button"
            onClick={handleAutoScoutAndSeed}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-200 font-medium text-xs transition-colors cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-violet-400" />
            <span>Find Jobs Automatically</span>
          </button>

          {/* Density Switcher: 4-Stage Compact vs 6-Stage Detailed */}
          <div className="flex items-center gap-1 p-1 bg-white/[0.03] border border-white/[0.08] rounded-full text-xs">
            <button
              type="button"
              onClick={() => setViewDensity("compact")}
              className={clsx(
                "px-3 py-1 rounded-full font-medium transition-all cursor-pointer",
                viewDensity === "compact"
                  ? "bg-white text-zinc-950 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              4-Stage Compact
            </button>
            <button
              type="button"
              onClick={() => setViewDensity("detailed")}
              className={clsx(
                "px-3 py-1 rounded-full font-medium transition-all cursor-pointer",
                viewDensity === "detailed"
                  ? "bg-white text-zinc-950 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              6-Stage Detailed
            </button>
          </div>

          {/* Layout Mode: Board vs List */}
          <div className="flex items-center gap-1 p-1 bg-white/[0.03] border border-white/[0.08] rounded-full text-xs">
            <button
              type="button"
              onClick={() => setLayoutMode("board")}
              className={clsx(
                "p-1.5 rounded-full transition-all cursor-pointer",
                layoutMode === "board"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
              title="Kanban Board View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("table")}
              className={clsx(
                "p-1.5 rounded-full transition-all cursor-pointer",
                layoutMode === "table"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 codeai-bento-card p-3.5 rounded-2xl">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by company or role..."
            className="w-full pl-9 pr-3 py-1.5 bg-[#050508] border border-white/[0.08] rounded-xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-white/[0.2] transition-colors"
          />
        </div>

        {/* Priority Filter */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-zinc-400 font-mono">Priority:</span>
          {(["all", "high", "medium", "low"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={clsx(
                "px-2.5 py-1 rounded-full text-xs font-medium capitalize transition-all cursor-pointer",
                priorityFilter === p
                  ? "bg-white text-zinc-950 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Board or Table Render */}
      {loading ? (
        <div className="flex items-center justify-center py-24 text-[#71717A] gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#A78BFA]" />
          <span className="text-xs">Loading application pipeline...</span>
        </div>
      ) : cards.length === 0 ? (
        <div className="p-12 rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] text-center space-y-4 max-w-xl mx-auto my-8">
          <div className="w-12 h-12 rounded-xl bg-[#121212] border border-[#292929] text-[#A1A1AA] flex items-center justify-center mx-auto">
            <Briefcase className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#F5F5F5]">No applications yet.</h3>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Find a job you like on the Find Jobs page and save it here to track your progress.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5F5F5] hover:bg-[#E4E4E7] text-[#000000] font-semibold text-xs transition-colors cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Find Jobs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ) : layoutMode === "board" ? (
        /* Kanban Board View */
        <div
          className={clsx(
            "grid gap-4 items-start",
            viewDensity === "compact"
              ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
              : "grid-cols-1 md:grid-cols-3 xl:grid-cols-6"
          )}
        >
          {activeStages.map((stage) => {
            const stageCards = filteredCards.filter((c) =>
              stage.statuses.includes(c.status)
            );
            const isDropActive = activeDropZone === stage.id;
            const isFirstStage =
              stage.id === "wishlist" || stage.id === "Wishlist";

            return (
              <div
                key={stage.id}
                onDragOver={(e) => handleDragOver(e, stage.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, stage.defaultStatus)}
                className={clsx(
                  "flex flex-col rounded-xl bg-[#0A0A0A] border border-t-2 border-[#1D1D1D] min-h-[500px] transition-colors",
                  stage.accentColor,
                  isDropActive
                    ? "ring-2 ring-[#A78BFA]/70 bg-[#121212]"
                    : ""
                )}
              >
                {/* Column Header */}
                <div className="p-3.5 border-b border-[#1D1D1D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#F5F5F5]">
                      {stage.label}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#121212] text-[#71717A] border border-[#1D1D1D] tabular-nums">
                      {stageCards.length}
                    </span>
                  </div>
                </div>

                {/* Cards Container */}
                <div className="p-2.5 space-y-2.5 flex-1 flex flex-col overflow-y-auto max-h-[70vh]">
                  <AnimatePresence mode="popLayout">
                    {stageCards.map((card) => {
                      const isCardSelected = selectedCard?.id === card.id;
                      const isSynthesizing = synthesizingCardIds.has(card.id);
                      const isReadyPrep = readyPrepPackCardIds.has(card.id) || card.status === "Interview" || card.status === "Phone Screen";

                      return (
                        <motion.div
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          transition={{ duration: 0.2 }}
                          key={card.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e as any, card.id)}
                          onClick={() => setSelectedCard(card)}
                          className={clsx(
                            "rounded-xl border p-3.5 bg-[#0D0D0D] cursor-grab active:cursor-grabbing hover:border-[#292929] hover:bg-[#121212] transition-all relative group",
                            isSynthesizing
                              ? "border-indigo-500/80 shadow-[0_0_25px_-5px_rgba(99,102,241,0.4)] ring-1 ring-indigo-500/50 codeai-border-beam"
                              : isCardSelected
                              ? "border-[#A78BFA] ring-1 ring-[#A78BFA]/40"
                              : "border-[#1D1D1D]"
                          )}
                        >
                        {/* Company Avatar + Name & Status Pill */}
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <div className="w-7 h-7 rounded-lg bg-[#121212] border border-[#292929] text-[#F5F5F5] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                              {card.companyLogo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={card.companyLogo}
                                  alt={card.company}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = "none";
                                  }}
                                />
                              ) : (
                                <span>{card.logo || card.company.slice(0, 2).toUpperCase()}</span>
                              )}
                            </div>
                            <span className="text-xs font-bold text-[#F5F5F5] truncate">
                              {card.company}
                            </span>
                          </div>

                          {/* 1-Click Status Dropdown Pill */}
                          <select
                            value={card.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              handleStatusChange(
                                card.id,
                                e.target.value as KanbanStatus
                              )
                            }
                            className={clsx(
                              "text-[10px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none appearance-none pr-3",
                              STATUS_PILL_COLOR[card.status]
                            )}
                          >
                            {ALL_STATUSES.map((s) => (
                              <option key={s} value={s} className="bg-[#0D0D0D] text-[#F5F5F5]">
                                {STATUS_DISPLAY_LABEL[s] || s}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Role Title */}
                        <p className="text-xs text-[#A1A1AA] font-medium mb-3 line-clamp-1">
                          {card.title}
                        </p>

                        {/* Match, Skill Status & Priority */}
                        <div className="flex items-center justify-between text-[11px] mb-2 pt-2 border-t border-[#171717] flex-wrap gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {card.matchScore > 0 && (
                              <span className="text-[#10B981] font-bold font-mono text-[10px] bg-[#10B981]/10 border border-[#10B981]/25 px-1.5 py-0.5 rounded tabular-nums">
                                {card.matchScore}% Match
                              </span>
                            )}
                            {card.notes && (card.notes.includes("Bluff Risk") || card.notes.includes("Redis") || card.notes.includes("PostgreSQL")) && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#F43F5E]/10 border border-[#F43F5E]/25 text-[#F43F5E]">
                                <AlertTriangle className="w-2.5 h-2.5 text-[#F43F5E]" />
                                <span>Needs Verification</span>
                              </span>
                            )}
                            {card.salary && (
                              <span className="text-[10px] text-[#71717A] font-medium truncate">
                                {card.salary}
                              </span>
                            )}
                          </div>

                          <span
                            className={clsx(
                              "text-[10px] font-semibold px-2 py-0.5 rounded-md border capitalize shrink-0",
                              PRIORITY_COLOR[card.priority]
                            )}
                          >
                            {card.priority}
                          </span>
                        </div>

                        {/* Reactive Prep Pack / Synthesizing State */}
                        {isSynthesizing ? (
                          <div className="my-2.5 p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
                            <span className="font-mono text-[10px] uppercase tracking-wider text-indigo-300 font-semibold animate-pulse">
                              SYNTHESIZING PREP PACK...
                            </span>
                          </div>
                        ) : isReadyPrep ? (
                          <div className="my-2.5 p-2 rounded-lg bg-white/[0.02] border border-white/[0.08] space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-indigo-400 font-semibold flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                                AUTONOMOUS PREP PACK
                              </span>
                              <span className="font-mono text-[9px] text-zinc-500">READY</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                              <Link
                                href={`/interview/dsa?company=${encodeURIComponent(card.company)}`}
                                onClick={(e) => e.stopPropagation()}
                                className="px-1.5 py-1 rounded bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-[9px] font-mono font-semibold text-indigo-300 text-center transition-colors truncate"
                                title="View 3 Company DSA Problems"
                              >
                                3 DSA READY
                              </Link>
                              <Link
                                href="/dashboard"
                                onClick={(e) => e.stopPropagation()}
                                className="px-1.5 py-1 rounded bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/30 text-[9px] font-mono font-semibold text-violet-300 text-center transition-colors truncate"
                                title="View Staged JD Diff"
                              >
                                JD DIFF
                              </Link>
                              <Link
                                href="/interview/customize"
                                onClick={(e) => e.stopPropagation()}
                                className="px-1.5 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[9px] font-mono font-semibold text-emerald-300 text-center transition-colors truncate"
                                title="Launch Tailored Mock Interview"
                              >
                                LAUNCH MOCK
                              </Link>
                            </div>
                          </div>
                        ) : null}

                        {/* Next Action Date / Step or Added Date */}
                        {card.nextStep ? (
                          <div className="flex items-center gap-1.5 text-[10px] text-[#F59E0B] bg-[#F59E0B]/10 px-2 py-1 rounded-md border border-[#F59E0B]/20">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {card.nextStep}
                              {card.nextStepDate ? ` (${card.nextStepDate})` : ""}
                            </span>
                          </div>
                        ) : card.appliedDate ? (
                          <div className="text-[10px] text-[#71717A] flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>Applied: {card.appliedDate}</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-[#71717A] flex items-center gap-1">
                            <Briefcase className="w-3 h-3 text-[#52525B]" />
                            <span className="truncate">
                              {card.source ? `Source: ${card.source}` : "Discovered opportunity"}
                            </span>
                          </div>
                        )}

                        {/* ─── FEATURE 5: OPEN AGENT WAR-ROOM BUTTON ─── */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setWarRoomCard(card);
                          }}
                          className={clsx(
                            "mt-2.5 w-full py-1.5 px-3 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                            card.status === "Interview" || card.status === "Phone Screen"
                              ? "bg-[#F5F5F5] hover:bg-[#E4E4E7] border-[#F5F5F5] text-[#000000]"
                              : card.status === "Applied"
                              ? "bg-[#121212] hover:bg-[#1A1A1A] border-[#292929] text-[#F5F5F5]"
                              : "bg-[#121212] hover:bg-[#1A1A1A] border-[#1D1D1D] text-[#A1A1AA] hover:text-[#F5F5F5]"
                          )}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Interview Prep Kit</span>
                        </button>
                      </motion.div>
                    );
                  })}
                  </AnimatePresence>

                  {/* Empty States */}
                  {stageCards.length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center">
                      {isFirstStage ? (
                        <div className="space-y-3">
                          <div className="w-10 h-10 rounded-lg bg-[#121212] border border-[#292929] text-[#A1A1AA] flex items-center justify-center mx-auto">
                            <Briefcase className="w-5 h-5" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[#F5F5F5]">
                              No jobs added yet.
                            </p>
                            <p className="text-[11px] text-[#71717A] max-w-[200px] mx-auto leading-relaxed">
                              Start building your application pipeline by importing jobs from Job Discovery.
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                            <button
                              type="button"
                              onClick={handleAutoScoutAndSeed}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-[#E4E4E7] text-[#000000] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Bot className="w-3.5 h-3.5" />
                              <span>Find Jobs Automatically</span>
                            </button>
                          </div>
                        </div>
                      ) : stage.id === "applied" || stage.id === "Applied" ? (
                        <div className="space-y-1.5 text-[#71717A]">
                          <div className="w-8 h-8 rounded-lg bg-[#121212] border border-[#292929] flex items-center justify-center mx-auto text-[#38BDF8]">
                            <Send className="w-4 h-4" />
                          </div>
                          <p className="text-xs font-medium text-[#F5F5F5]">
                            No applications in this stage
                          </p>
                          <p className="text-[10px] text-[#71717A] max-w-[180px] mx-auto leading-relaxed">
                            Drag jobs here once you submit an application or complete an OA.
                          </p>
                        </div>
                      ) : stage.id === "interviewing" || stage.id === "Interview" || stage.id === "Phone Screen" ? (
                        <div className="space-y-1.5 text-[#71717A]">
                          <div className="w-8 h-8 rounded-lg bg-[#121212] border border-[#292929] flex items-center justify-center mx-auto text-[#F59E0B]">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <p className="text-xs font-medium text-[#F5F5F5]">
                            No interviews scheduled
                          </p>
                          <p className="text-[10px] text-[#71717A] max-w-[180px] mx-auto leading-relaxed">
                            Move applications here when interview rounds or screenings are confirmed.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1.5 text-[#71717A]">
                          <div className="w-8 h-8 rounded-lg bg-[#121212] border border-[#292929] flex items-center justify-center mx-auto text-[#10B981]">
                            <Award className="w-4 h-4" />
                          </div>
                          <p className="text-xs font-medium text-[#F5F5F5]">
                            No final decisions yet
                          </p>
                          <p className="text-[10px] text-[#71717A] max-w-[180px] mx-auto leading-relaxed">
                            Track job offers, negotiations, and outcome decisions here.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Table / List View */
        <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A0A0A] text-[#71717A] border-b border-[#1D1D1D] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Match / Salary</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717] text-[#A1A1AA]">
                {filteredCards.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center">
                      <div className="max-w-sm mx-auto space-y-3">
                        <div className="w-12 h-12 rounded-xl bg-[#121212] border border-[#292929] text-[#A1A1AA] flex items-center justify-center mx-auto">
                          <Briefcase className="w-6 h-6" />
                        </div>
                        <h4 className="text-sm font-semibold text-[#F5F5F5]">
                          No applications in pipeline
                        </h4>
                        <p className="text-xs text-[#71717A]">
                          Switch to Kanban view or import open positions from live job APIs directly into your Saved / Wishlist.
                        </p>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setLayoutMode("board");
                            setShowJobImportModal(true);
                          }}
                          className="gap-1.5 text-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Add Job Application</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredCards.map((card) => (
                    <tr
                      key={card.id}
                      onClick={() => setSelectedCard(card)}
                      className="hover:bg-[#121212] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-semibold text-[#F5F5F5] flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded bg-[#121212] border border-[#292929] text-[#F5F5F5] font-bold text-[10px] flex items-center justify-center shrink-0">
                          {card.logo || card.company.slice(0, 2).toUpperCase()}
                        </div>
                        <span>{card.company}</span>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-[#F5F5F5]/90">
                        {card.title}
                      </td>

                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={card.status}
                          onChange={(e) =>
                            handleStatusChange(
                              card.id,
                              e.target.value as KanbanStatus
                            )
                          }
                          className={clsx(
                            "text-[10px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none appearance-none pr-3",
                            STATUS_PILL_COLOR[card.status]
                          )}
                        >
                          {ALL_STATUSES.map((s) => (
                            <option
                              key={s}
                              value={s}
                              className="bg-[#0D0D0D] text-[#F5F5F5]"
                            >
                              {STATUS_DISPLAY_LABEL[s] || s}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          {card.matchScore > 0 ? (
                            <span className="text-[#10B981] font-bold tabular-nums">
                              {card.matchScore}%
                            </span>
                          ) : null}
                          {card.salary && (
                            <span className="text-[#71717A] text-[11px]">
                              {card.matchScore > 0 ? "• " : ""}{card.salary}
                            </span>
                          )}
                          {!card.salary && (!card.matchScore || card.matchScore === 0) && (
                            <span className="text-[#52525B] text-[11px]">Not specified</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={clsx(
                            "text-[10px] font-semibold px-2 py-0.5 rounded-md border capitalize",
                            PRIORITY_COLOR[card.priority]
                          )}
                        >
                          {card.priority}
                        </span>
                      </td>

                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleDeleteCard(card.id)}
                          className="text-[#71717A] hover:text-[#F43F5E] p-1 transition-colors cursor-pointer"
                          title="Delete Application"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-over Detail Panel */}
      {selectedCard && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/80 animate-fadeIn">
          <div className="w-full max-w-md bg-[#0D0D0D] border-l border-[#1D1D1D] h-full p-6 overflow-y-auto space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-[#1D1D1D]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#121212] border border-[#292929] text-[#F5F5F5] font-bold text-sm flex items-center justify-center shrink-0">
                  {selectedCard.logo || selectedCard.company.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F5F5F5]">
                    {selectedCard.company}
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">{selectedCard.title}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="p-1 rounded-lg text-[#71717A] hover:text-[#F5F5F5] hover:bg-[#121212] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#F5F5F5]">
                Pipeline Stage
              </label>
              <select
                value={selectedCard.status}
                onChange={(e) =>
                  handleStatusChange(
                    selectedCard.id,
                    e.target.value as KanbanStatus
                  )
                }
                className="w-full bg-[#080808] border border-[#1D1D1D] rounded-lg p-2.5 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#292929]"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s} className="bg-[#0D0D0D]">
                    {STATUS_DISPLAY_LABEL[s] || s}
                  </option>
                ))}
              </select>
            </div>

            {/* External Links & Metadata */}
            {(selectedCard.url || selectedCard.sourceUrl || selectedCard.location || selectedCard.closingDate) && (
              <div className="p-3 rounded-xl bg-[#0A0A0A] border border-[#1D1D1D] space-y-2 text-xs">
                {selectedCard.location && <p className="text-[#A1A1AA]">Location: {selectedCard.location}</p>}
                {selectedCard.source && <p className="text-[#A1A1AA]">Source: {selectedCard.source}</p>}
                {selectedCard.closingDate && (
                  <p className="text-[#A1A1AA]">
                    Deadline: {selectedCard.closingDate}
                    {selectedCard.deadlineProvenance === "verified_source" ? " · verified by source" : " · user entered"}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {selectedCard.url && (
                    <a href={selectedCard.url} target="_blank" rel="noopener noreferrer" className="text-[#F5F5F5] hover:text-[#A1A1AA] underline inline-flex items-center gap-1">
                      Application page <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {selectedCard.sourceUrl && selectedCard.sourceUrl !== selectedCard.url && (
                    <a href={selectedCard.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#F5F5F5] hover:text-[#A1A1AA] underline inline-flex items-center gap-1">
                      Listing source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Priority & Match */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-[10px] text-[#71717A] uppercase tracking-wider font-semibold">
                  Match Score
                </span>
                <p className="text-xl font-bold text-emerald-400 tabular-nums">
                  {selectedCard.matchScore > 0 ? `${selectedCard.matchScore}%` : "Not evaluated"}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-[#71717A] uppercase tracking-wider font-semibold">
                  Priority
                </span>
                <p className="text-sm font-semibold capitalize text-[#F5F5F5]">
                  {selectedCard.priority} Priority
                </p>
              </div>
            </div>

            {/* Next Steps & Action Dates */}
            <div className="p-4 rounded-xl bg-[#0A0A0A] border border-[#1D1D1D] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  Next Step Action
                </span>
                {selectedCard.nextStepDate && (
                  <span className="text-[10px] text-[#71717A]">
                    {selectedCard.nextStepDate}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#A1A1AA]">
                {selectedCard.nextStep || "No scheduled interview or next action set."}
              </p>
            </div>

            {/* Notes Section */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#F5F5F5]">
                Application Notes
              </label>
              <textarea
                rows={4}
                defaultValue={selectedCard.notes || ""}
                onBlur={async (e) => {
                  const val = e.target.value.trim();
                  await updateApplication(selectedCard.id, { notes: val });
                  showToast("Saved application notes.");
                }}
                placeholder="Add preparation links, interviewer feedback, or notes..."
                className="w-full bg-[#080808] border border-[#1D1D1D] rounded-lg p-3 text-xs text-[#F5F5F5] placeholder-[#52525B] focus:outline-none focus:border-[#292929]"
              />
              <span className="text-[10px] text-[#71717A]">
                Auto-saves when you click out of the box.
              </span>
            </div>

            {/* Practice Interview Button */}
            <button
              type="button"
              onClick={() => handlePracticeInterview(selectedCard)}
              className="w-full py-2.5 px-4 rounded-lg bg-[#F5F5F5] hover:bg-[#E4E4E7] text-[#000000] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Practice Interview for This Role</span>
            </button>

            {/* Footer Actions */}
            <div className="pt-4 border-t border-[#1D1D1D] flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleDeleteCard(selectedCard.id)}
                className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Application
              </button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedCard(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* API-Powered Job Import Modal */}
      <JobImportModal
        isOpen={showJobImportModal}
        onClose={() => setShowJobImportModal(false)}
        onAddJob={handleAddJobFromApi}
        existingCards={cards}
      />

      {/* ─── FEATURE 5: COMPANY WAR-ROOM MODAL ─── */}
      {warRoomCard && (
        <CompanyWarRoomModal
          card={warRoomCard}
          isOpen={Boolean(warRoomCard)}
          onClose={() => setWarRoomCard(null)}
          onLaunchProbe={(skillName) => {
            setWarRoomCard(null);
            openProbeModal(skillName);
          }}
        />
      )}
    </div>
  );
}
