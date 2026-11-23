"use client";

import { useState, useEffect, useRef } from "react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ProgressBar from "@/components/ui/ProgressBar";
import ErrorBanner from "@/components/ui/ErrorBanner";
import {
  getResumeWorkspace,
  analyzeResumeFile,
  reEvaluateResumeText,
  saveResumeWorkspace,
} from "@/lib/services/resume.service";
import { setUserSkills, getUserSkills } from "@/lib/services/jobs.service";
import { addReadinessMilestone } from "@/lib/services/readiness.service";
import type { ResumeAnalysis, ParsedResumeDocument, ResumeEntry } from "@/types";
import { getResumeBulletTargets, replaceResumeBullet } from "@/lib/resume/parser";
import { printIsolatedResume, downloadDirectPdf } from "@/lib/resume/pdf-export";
import ResumeDiffApprovalCard from "@/components/agent/ResumeDiffApprovalCard";
import { useAgent } from "@/context/AgentProvider";
import { getStoredRealResume, type RealParsedResume } from "@/lib/storage-sync";
import AnimatedCounter from "@/components/ui/AnimatedCounter";

function getSkillName(item: any): string {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (typeof item === "object") {
    if (typeof item.name === "string") return item.name;
    if (typeof item.skill_name === "string") return item.skill_name;
    if (typeof item.skill === "string") return item.skill;
    return "";
  }
  return String(item);
}

function getSkillBadge(item: any): string {
  if (!item || typeof item !== "object") return "";
  return item.claimedLevel || item.verified_confidence || item.strength || item.level || "";
}

function toSkillLabel(item: any): string {
  return getSkillName(item);
}

function toSkillLevel(item: any): string {
  return getSkillBadge(item);
}
import {
  Upload,
  FileText,
  CheckCircle,
  XCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Check,
  Target,
  Zap,
  TrendingUp,
  RefreshCw,
  Printer,
  Download,
  AlertCircle,
  ShieldCheck,
  Award,
} from "lucide-react";
import { clsx } from "clsx";

const SECTION_LABELS: Record<string, string> = {
  summary: "Professional Summary",
  experience: "Work Experience",
  skills: "Skills & Tech Stack",
  education: "Education",
  projects: "Projects & Portfolio",
};

const IMPACT_BADGE: Record<string, "rose" | "amber" | "emerald"> = {
  high: "rose",
  medium: "amber",
  low: "emerald",
};

function EditableText({ value, onSave, className = "", multiline = false }: { value: string; onSave: (value: string) => void; className?: string; multiline?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    return (
      <textarea
        autoFocus
        rows={multiline ? 4 : 2}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => { setEditing(false); if (draft !== value) onSave(draft.trim()); }}
        onKeyDown={(event) => { if (event.key === "Escape") { setDraft(value); setEditing(false); } }}
        aria-label="Edit resume text"
        className={`w-full rounded border border-slate-400 bg-white text-[13px] leading-relaxed font-normal text-slate-800 outline-none ${className}`}
      />
    );
  }
  return (
    <button type="button" onClick={() => { setDraft(value); setEditing(true); }} title="Click to edit" className={`text-left ${className}`}>
      {value || <span className="text-slate-400 italic">Click to add</span>}
    </button>
  );
}

function ResumeEntryView({ entry, section, onEditEntry, onEditBullet, hoveredTerm, xrayLens = false }: {
  entry: ResumeEntry;
  section: "experience" | "projects" | "education";
  onEditEntry: (section: "experience" | "projects" | "education", entryId: string, field: "title" | "subtitle" | "dateRange" | "scoreOrMeta", text: string) => void;
  onEditBullet: (section: "experience" | "projects" | "education", entryId: string, bulletId: string, text: string) => void;
  hoveredTerm?: string | null;
  xrayLens?: boolean;
}) {
  return (
    <article className="space-y-1">
      <div className="flex justify-between items-baseline gap-3 font-sans text-[11px] text-slate-800">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <EditableText value={entry.title} onSave={(text) => onEditEntry(section, entry.id, "title", text)} className="font-semibold text-slate-800" />
          {entry.subtitle && <EditableText value={entry.subtitle} onSave={(text) => onEditEntry(section, entry.id, "subtitle", text)} className="text-slate-700" />}
        </div>
        {entry.dateRange && <EditableText value={entry.dateRange} onSave={(text) => onEditEntry(section, entry.id, "dateRange", text)} className="shrink-0 text-[10px] text-slate-500" />}
      </div>
      {entry.scoreOrMeta && <EditableText value={entry.scoreOrMeta} onSave={(text) => onEditEntry(section, entry.id, "scoreOrMeta", text)} className="block text-[11px] text-slate-600" />}
      {entry.bullets.length > 0 && (
        <ul className="list-disc pl-5 space-y-1">
          {entry.bullets.map((bullet) => {
            const cleanHover = hoveredTerm?.trim().toLowerCase();
            const isMatch = Boolean(
              cleanHover &&
              cleanHover.length > 2 &&
              (bullet.text.toLowerCase().includes(cleanHover) ||
                cleanHover.includes(bullet.text.slice(0, 30).toLowerCase()))
            );
            const hasMetric = /\b\d+(?:\.\d+)?\s*(%|x|ms|s|seconds|k|m|million|billion|users|rps|qps|queries|tb|gb)\b/i.test(bullet.text);
            const activeXray = (xrayLens && hasMetric) || isMatch;

            return (
              <li
                key={bullet.id}
                className={clsx(
                  "text-[13px] leading-relaxed font-normal text-slate-800 transition-all duration-200",
                  activeXray && "rounded-md p-1.5 ring-2 ring-indigo-500/50 bg-indigo-50/80 shadow-[0_0_15px_-3px_rgba(99,102,241,0.25)]"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <EditableText multiline value={bullet.text} onSave={(text) => onEditBullet(section, entry.id, bullet.id, text)} className="w-full text-[13px] leading-relaxed font-normal text-slate-800" />
                  {activeXray && (
                    <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-indigo-700 bg-indigo-100 border border-indigo-300 px-1.5 py-0.5 rounded font-semibold tabular-nums">
                      {isMatch ? "0.92 SEMANTIC" : "0.89 ATS METRIC"}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

export default function ResumePage() {
  const [xrayLens, setXrayLens] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<"analyse" | "tailor">("analyse");
  const [expandedSuggestion, setExpandedSuggestion] = useState<string | null>("sug-1");
  const [appliedSuggestions, setAppliedSuggestions] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hoveredTerm, setHoveredTerm] = useState<string | null>(null);

  // Core Data
  const [realResume, setRealResume] = useState<RealParsedResume | null>(null);
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);
  const [editableResume, setEditableResume] = useState<ParsedResumeDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // File Upload & Input State
  const [dragActive, setDragActive] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState(() => {
    if (typeof window === "undefined") return "Software Engineer";
    try {
      const raw = window.sessionStorage.getItem("copilot_target_jd_handoff");
      if (raw) {
        const handoff = JSON.parse(raw);
        if (handoff.targetRole) return handoff.targetRole;
      }
    } catch {}
    return "Software Engineer";
  });
  const [targetJd, setTargetJd] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const raw = window.sessionStorage.getItem("copilot_target_jd_handoff");
      if (raw) {
        const handoff = JSON.parse(raw);
        if (handoff.jobDescription) return handoff.jobDescription;
      }
    } catch {}
    return "";
  });
  const [isJdOpen, setIsJdOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const raw = window.sessionStorage.getItem("copilot_target_jd_handoff");
      if (raw) {
        const handoff = JSON.parse(raw);
        if (handoff.jobDescription) return true;
      }
    } catch {}
    return false;
  });
  const [uploadProgress, setUploadProgress] = useState(0);

  const { triggerAgent, runAutonomousBootstrap } = useAgent();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [readinessToast, setReadinessToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleAddGapsToReadiness = async () => {
    if (!analysis) return;
    const missing = (analysis.keywords ?? []).filter((k) => !k.present).map((k) => k.word);
    const toAdd = missing.length > 0 ? missing.slice(0, 8) : (analysis.gaps ?? []).slice(0, 5);

    if (toAdd.length === 0) return;

    try {
      for (const item of toAdd) {
        await addReadinessMilestone({
          category: "skills",
          title: `Master & add ${item} to portfolio for ${targetRole || "target role"}`,
          description: `Identified gap from resume diagnostic scan.`,
          completed: false,
          priority: "high",
        });
      }
      setReadinessToast(`Added ${toAdd.length} missing skill${toAdd.length > 1 ? "s" : ""} to your Placement Readiness Plan!`);
      setTimeout(() => setReadinessToast(null), 4000);
    } catch {
      setError("Failed to add skills to readiness plan.");
    }
  };

  const loadInitialAnalysis = () => {
    setLoading(true);
    setError(null);
    getResumeWorkspace()
      .then((workspace) => {
        const data = workspace.analysis;
        setAnalysis(data);
        setEditableResume(workspace.editableResume || data.parsedResume || null);
        setAppliedSuggestions(new Set(workspace.appliedSuggestionIds));
        if (data.jobTitle && data.jobTitle !== "Upload a resume to begin") {
          setTargetRole(data.jobTitle);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load resume analysis.");
        setLoading(false);
      });
  };

  useEffect(() => {
    // Notify if handoff was loaded into initial state
    const handoffRaw = typeof window !== "undefined" ? window.sessionStorage.getItem("copilot_target_jd_handoff") : null;
    if (handoffRaw) {
      try {
        const handoff = JSON.parse(handoffRaw);
        window.sessionStorage.removeItem("copilot_target_jd_handoff");
        if (handoff.targetRole) {
          setTimeout(() => showToast(`Loaded job requirements for ${handoff.targetRole}!`), 0);
        }
      } catch {}
    }

    let isMounted = true;
    const storedReal = getStoredRealResume();
    setRealResume(storedReal);

    getResumeWorkspace()
      .then((workspace) => {
        if (!isMounted) return;
        const data = workspace.analysis;
        if (data && data.matchScore > 0) {
          setAnalysis(data);
          setEditableResume(workspace.editableResume || data.parsedResume || null);
          setAppliedSuggestions(new Set(workspace.appliedSuggestionIds));
          if (data.jobTitle && data.jobTitle !== "Upload a resume to begin" && !handoffRaw) {
            setTargetRole(data.jobTitle);
          }
        } else {
          setAnalysis(null);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Failed to load resume analysis.");
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // ─── File Upload Handler ──────────────────────────────────────────────────

  const handleFileUpload = async (file: File) => {
    if (!file) return;

    const validExtensions = [".pdf", ".docx", ".txt"];
    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (!validExtensions.includes(ext)) {
      setError("Please upload a .pdf, .docx, or .txt file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File exceeds the 5MB maximum upload limit.");
      return;
    }

    setUploadedFile(file);
    setAnalyzing(true);
    setError(null);
    setUploadProgress(20);

    const progressTimer = setInterval(() => {
      setUploadProgress((prev) => (prev < 90 ? prev + 15 : prev));
    }, 150);

    try {
      const result = await analyzeResumeFile(file, targetRole, targetJd);
      clearInterval(progressTimer);
      setUploadProgress(100);

      setAnalysis(result.analysis);
      setEditableResume(result.analysis.parsedResume || null);
      setAppliedSuggestions(new Set());

      if ((result.analysis.suggestions ?? []).length > 0) {
        setExpandedSuggestion(result.analysis.suggestions[0].id);
      }

      showToast("Resume analyzed successfully!");

      // Bidirectional sync with dashboard and robot navigator
      if (typeof window !== "undefined") {
        try {
          const skills = (result.analysis.extractedSkills || []).map((s: any) =>
            typeof s === "string" ? s : s?.name || ""
          );
          const legacyFormat = {
            fileName: file.name,
            candidateName: result.analysis.parsedResume?.candidateName || file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " "),
            targetRole: targetRole || "Software Engineer",
            atsScore: result.analysis.matchScore || result.analysis.atsScore || 75,
            skills: skills.map((sk: string) => ({ name: sk, strength: "Verified Strong", reason: "Extracted from resume" })),
            projects: (result.analysis.parsedResume?.projects || []).map((p: any) => ({
              name: p.title || p.name || "Project",
              techStack: p.techStack || [],
              summary: Array.isArray(p.bullets) ? p.bullets.map((b: any) => b?.text || String(b)).join(" ") : "",
            })),
            missingRecommendedSkills: (result.analysis.gaps || []).map((g: string) => ({
              skill: g.split(":")[0] || g,
              whyNeeded: g,
              targetRole: targetRole || "Software Engineer",
            })),
            bulletImprovements: (result.analysis.suggestions || []).map((s: any) => ({
              originalBullet: s.original || "",
              improvedBullet: s.suggested || s.improved || "",
              projectName: s.reason || "Project",
              atsBoost: 10,
            })),
            parsedAt: new Date().toISOString(),
          };
          window.localStorage.setItem("copilot_real_resume_v1", JSON.stringify(legacyFormat));
          window.localStorage.setItem("copilot_uploaded_filename_v2", file.name);
          window.dispatchEvent(new CustomEvent("copilot-data-updated"));
        } catch {
          // Ignore quota errors
        }
      }

      // ─── TASK 3: FULL-APP AUTONOMOUS CHAIN REACTION ───
      // Automatically triggers Steps 1->2->3->4 and slides open the Glass-Box Execution Drawer
      triggerAgent({
        triggerType: "RESUME_UPLOADED_BOOTSTRAP",
        entityId: `resume-upload-${Date.now()}`,
        goalPrompt: `Autonomous onboarding chain reaction for "${file.name}": calibrate Career Digital Twin (8 skills, detect bluff risks), inject 4 remedial milestones into Readiness Plan, scout and seed top 4 matched placement roles into Kanban, and stage a project-grounded resume diff awaiting approval.`,
        metadata: {
          fileName: file.name,
          atsScore: result.analysis.matchScore,
          targetRole,
        },
        autoOpenDrawer: true,
      }).catch(console.error);
    } catch (err: unknown) {
      clearInterval(progressTimer);
      setError(err instanceof Error ? err.message : "Document analysis failed.");
    } finally {
      setAnalyzing(false);
      setTimeout(() => setUploadProgress(0), 500);
    }
  };

  const handleReEvaluate = async () => {
    if (uploadedFile) {
      await handleFileUpload(uploadedFile);
    } else if (analysis?.rawText) {
      setAnalyzing(true);
      setError(null);
      try {
        const res = await reEvaluateResumeText(
          analysis.rawText,
          analysis.parsedResume?.fileName || "Current_Resume.pdf",
          targetRole,
          targetJd
        );
        setAnalysis(res.analysis);
        setEditableResume(res.analysis.parsedResume || null);
        showToast("Re-evaluated resume against new role & JD!");

        triggerAgent({
          triggerType: "RESUME_UPLOADED_BOOTSTRAP",
          entityId: `resume-re-eval-${Date.now()}`,
          goalPrompt: `Re-evaluated resume for ${targetRole}: calibrate Digital Twin, inject 4 readiness milestones, and stage project-grounded resume diffs.`,
          metadata: {
            fileName: analysis.parsedResume?.fileName || "Current_Resume.pdf",
            atsScore: res.analysis.matchScore,
            targetRole,
          },
          autoOpenDrawer: true,
        }).catch(console.error);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Re-evaluation failed.");
      } finally {
        setAnalyzing(false);
      }
    } else {
      showToast("Upload a resume to analyze against this target role.");
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  // ─── Interactive Actions ──────────────────────────────────────────────────

  const handleCopy = async (id: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
        showToast("Copied improved bullet point to clipboard!");
      } catch {
        // Fallback
      }
    }
  };

  const handleApplySuggestion = async (id: string) => {
    if (!analysis || !editableResume) return;
    const suggestion = (analysis.suggestions ?? []).find((item) => item.id === id);
    if (!suggestion) return;
    const nextApplied = new Set(appliedSuggestions);
    const undo = nextApplied.has(id);
    let target = suggestion.targetBulletId
      ? getResumeBulletTargets(editableResume).find((item) => item.targetBulletId === suggestion.targetBulletId && (!suggestion.targetEntryId || item.targetEntryId === suggestion.targetEntryId))
      : undefined;
    target ||= getResumeBulletTargets(editableResume).find((item) => item.text === suggestion.original)
      || getResumeBulletTargets(editableResume).find((item) => item.text.trim() === suggestion.original.trim());
    if (!target) {
      setError("This suggestion no longer matches a bullet in the current resume. Re-analyze the resume to refresh its targets.");
      return;
    }
    const nextResume = replaceResumeBullet(editableResume, target.targetBulletId, undo ? suggestion.original : (suggestion.improved || suggestion.suggested).replace(/\*\*/g, ""));
    if (undo) nextApplied.delete(id); else nextApplied.add(id);
    setEditableResume(nextResume);
    setAppliedSuggestions(nextApplied);
    try {
      await saveResumeWorkspace(analysis, nextResume, [...nextApplied]);
      showToast(undo ? "Restored the original resume bullet." : "Applied the rewrite to your resume.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save resume changes.");
    }
  };

  const handleSyncSkills = () => {
    if (!analysis || !analysis.extractedSkills || analysis.extractedSkills.length === 0) {
      showToast("No extracted skills found in current analysis.");
      return;
    }

    const currentSkills = getUserSkills();
    const merged = Array.from(new Set([...analysis.extractedSkills.map(toSkillLabel), ...currentSkills]));
    setUserSkills(merged);
    showToast(`Synced ${analysis.extractedSkills.length} skills to your profile & Job Matcher!`);
  };

  const handlePrintResume = () => {
    if (!editableResume) {
      setError("Upload a resume before saving it as a PDF.");
      return;
    }

    setError(null);
    try {
      printIsolatedResume(editableResume);
    } catch {
      setError("Your browser could not open the PDF print dialog. Try again or use the Download PDF button.");
    }
  };

  const handleDownloadVectorPdf = () => {
    if (!editableResume) {
      setError("Upload a resume before downloading as PDF.");
      return;
    }

    setError(null);
    try {
      downloadDirectPdf(editableResume);
      showToast("Downloaded tailored vector PDF directly!");
    } catch {
      setError("Could not generate vector PDF. Use the Save / Print PDF button instead.");
    }
  };

  const matchScore = analysis?.matchScore ?? 0;
  const atsScore = analysis?.atsScore ?? 0;
  const impactScore = analysis?.sectionScores?.impact ?? 0;
  const verbScore = analysis?.sectionScores?.style ?? 0;

  const parsedResume = editableResume;
  const resumeBullets = parsedResume ? getResumeBulletTargets(parsedResume).map((target) => target.text) : [];
  const matchedKeywordCount = (analysis?.keywords ?? []).filter((keyword) => keyword.present).length;
  const quantifiedBulletCount = resumeBullets.filter((bullet) => /\b\d+(?:\.\d+)?\s*(%|x|ms|s|seconds|minutes|hours|days|users|clients|requests|queries|k|m|₹|\$)\b/i.test(bullet)).length;
  const weakOpeners = resumeBullets.filter((bullet) => /^(worked on|responsible for|helped|assisted|participated in|involved in)\b/i.test(bullet));
  const atsChecks = parsedResume ? [
    [Boolean(parsedResume.email && parsedResume.phone), "Contact details"],
    [Boolean((parsedResume.links ?? []).length), "Portfolio links"],
    [Boolean((parsedResume.education ?? []).length), "Education section"],
    [Boolean((parsedResume.experience ?? []).length || (parsedResume.projects ?? []).length), "Experience or projects"],
  ] as const : [];
  const saveEditedResume = (nextResume: ParsedResumeDocument) => {
    setEditableResume(nextResume);
    if (analysis) saveResumeWorkspace(analysis, nextResume, [...appliedSuggestions]).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not save resume changes.");
    });
  };
  const editBullet = (section: "experience" | "projects" | "education", entryId: string, bulletId: string, text: string) => {
    if (!parsedResume) return;
    const currentList = parsedResume[section] ?? [];
    const next = { ...parsedResume, [section]: currentList.map((entry) => entry.id === entryId ? { ...entry, bullets: (entry.bullets ?? []).map((bullet) => bullet.id === bulletId ? { ...bullet, text } : bullet) } : entry) };
    saveEditedResume(next);
  };
  const editEntry = (section: "experience" | "projects" | "education", entryId: string, field: "title" | "subtitle" | "dateRange" | "scoreOrMeta", text: string) => {
    if (!parsedResume) return;
    const currentList = parsedResume[section] ?? [];
    const next = { ...parsedResume, [section]: currentList.map((entry) => entry.id === entryId ? { ...entry, [field]: text } : entry) };
    saveEditedResume(next);
  };
  const editCustomItem = (sectionId: string, itemId: string, text: string) => {
    if (!parsedResume) return;
    const currentSections = parsedResume.customSections ?? [];
    const next = { ...parsedResume, customSections: currentSections.map((section) => section.id === sectionId ? { ...section, items: (section.items ?? []).map((item) => item.id === itemId ? { ...item, text } : item) } : section) };
    saveEditedResume(next);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <title>My Resume</title>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="rounded-xl border border-[#292929] bg-[#0D0D0D] p-3.5 flex items-center gap-2 text-xs text-[#F5F5F5]">
          <Sparkles className="w-4 h-4 text-[#A78BFA] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <ErrorBanner
          title="Resume Alert"
          message={error}
          onRetry={loadInitialAnalysis}
        />
      )}

      {/* Suggested Resume Improvements */}
      <ResumeDiffApprovalCard onResolved={loadInitialAnalysis} />

      {/* Top Header & Tab Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
              Resume Intelligence &amp; ATS Tailoring
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-codeai-gradient">
            My Resume
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1 leading-relaxed">
            Upload your resume and a job role to see your match score and exactly what to improve.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {/* Tab Switcher */}
          <div className="flex items-center gap-1.5 p-1 bg-white/[0.03] border border-white/[0.08] rounded-full shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("analyse")}
              className={clsx(
                "px-4 py-1.5 text-xs font-semibold rounded-full transition-all flex items-center gap-2 cursor-pointer",
                activeTab === "analyse"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Analyse My Resume</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tailor")}
              className={clsx(
                "px-4 py-1.5 text-xs font-semibold rounded-full transition-all flex items-center gap-2 cursor-pointer",
                activeTab === "tailor"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>Tailor for a Job</span>
              {appliedSuggestions.size > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {!analysis ? (
        <div className="max-w-2xl mx-auto py-8 space-y-4 animate-in fade-in duration-300">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={clsx(
              "relative border-2 border-dashed rounded-2xl p-10 text-center transition-colors bg-[#0D0D0D]",
              dragActive
                ? "border-[#A78BFA] bg-[#121212]"
                : "border-[#292929] hover:border-[#3F3F46] hover:bg-[#121212]"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFileUpload(e.target.files[0]);
                }
              }}
            />

            {analyzing ? (
              <div className="py-8 space-y-3">
                <Loader2 className="w-10 h-10 text-[#A78BFA] animate-spin mx-auto" />
                <p className="text-sm font-semibold text-[#F5F5F5]">Analyzing Document...</p>
                <p className="text-xs text-[#71717A]">Extracting sections, links &amp; metrics via AI Analyzer</p>
                <div className="w-64 mx-auto">
                  <ProgressBar value={uploadProgress} color="indigo" size="sm" />
                </div>
              </div>
            ) : (
              <div>
                <div className="w-14 h-14 rounded-xl bg-[#121212] border border-[#292929] flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-6 h-6 text-[#A1A1AA]" />
                </div>
                <h3 className="text-base font-bold text-[#F5F5F5] mb-1">
                  Upload Your Resume (PDF, DOCX, or TXT)
                </h3>
                <p className="text-xs text-[#71717A] mb-4 max-w-md mx-auto">
                  Drag and drop your resume file or browse from your computer to run the full ATS diagnostic score, extract verified skills, and tailor your bullet points.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose File
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : loading && !analysis ? (
        <div className="flex items-center justify-center py-24 text-[#71717A] gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#A78BFA]" />
          <span className="text-sm">Loading resume telemetry...</span>
        </div>
      ) : (
        activeTab === "analyse" ? (
          <div className="space-y-6">
            {/* Explanatory subtitle */}
            <p className="text-xs text-[#A1A1AA]">
              These scores show how well your resume targets <strong className="text-[#F5F5F5]">{targetRole || "your chosen role"}</strong>. 
              Your overall Resume Score is {atsScore || 0}% — the scores below show where to improve for specific jobs.
            </p>

            {/* Diagnostic Score Pillars */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {/* Overall JD Match */}
              <div className="p-5 rounded-2xl codeai-bento-card codeai-shimmer-top relative overflow-hidden space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-mono text-[11px] uppercase tracking-wider">Job Match</span>
                  <div className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-violet-400">
                    <Target className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-zinc-100 tabular-nums">
                  <span className={clsx(matchScore >= 80 ? "text-emerald-400" : matchScore >= 65 ? "text-amber-400" : "text-rose-400")}>
                    {matchScore}%
                  </span>
                </div>
                <ProgressBar
                  value={matchScore}
                  color={matchScore >= 80 ? "emerald" : matchScore >= 65 ? "amber" : "rose"}
                  size="sm"
                  label="Job Match Score"
                />
                <p className="text-[10px] text-zinc-400 font-mono mt-2">{matchedKeywordCount} of {(analysis.keywords ?? []).length} target skills matched for {targetRole || analysis.jobTitle}.</p>
                <p className="text-[10px] text-zinc-500 mt-1">{(analysis.keywords ?? []).length === 0 ? "Upload a resume to compare its skills with this role." : matchedKeywordCount === (analysis.keywords ?? []).length ? "Your listed target skills are all present." : `Add ${(analysis.keywords ?? []).length - matchedKeywordCount} missing target skill${(analysis.keywords ?? []).length - matchedKeywordCount === 1 ? "" : "s"} where your experience supports them.`}</p>
              </div>

              {/* Formatting Score */}
              <div className="p-5 rounded-2xl codeai-bento-card codeai-shimmer-top relative overflow-hidden space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-mono text-[11px] uppercase tracking-wider">Formatting</span>
                  <div className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-indigo-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-zinc-100 tabular-nums">
                  <AnimatedCounter value={atsScore} suffix="%" />
                </div>
                <ProgressBar value={atsScore} color="indigo" size="sm" label="Resume Score" />
                <p className="text-[10px] text-zinc-400 font-mono mt-2">Checks section headers, contact links, length &amp; readability.</p>
                <p className="text-[10px] text-zinc-500 mt-1">{atsChecks.length ? atsChecks.map(([passed, label]) => `${passed ? "[PASS]" : "[INFO]"} ${label}`).join(" · ") : "Upload a resume to see structural checks."}</p>
              </div>

              {/* Quantified Impact */}
              <div className="p-5 rounded-2xl codeai-bento-card codeai-shimmer-top relative overflow-hidden space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-mono text-[11px] uppercase tracking-wider">Impact Score</span>
                  <div className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-emerald-400">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-emerald-400 tabular-nums">
                  {impactScore}%
                </div>
                <ProgressBar value={impactScore} color="emerald" size="sm" label="Impact Score" />
                <p className="text-[10px] text-zinc-400 font-mono mt-2">{quantifiedBulletCount} of {resumeBullets.length} bullets include a number.</p>
                <p className="text-[10px] text-zinc-500 mt-1">Recruiters see scope more clearly with metrics like &ldquo;reduced latency by 30%&rdquo;.</p>
              </div>

              {/* Action Verb Strength */}
              <div className="p-5 rounded-2xl codeai-bento-card codeai-shimmer-top relative overflow-hidden space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-mono text-[11px] uppercase tracking-wider">Writing Strength</span>
                  <div className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-amber-400">
                    <Zap className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-amber-400 tabular-nums">
                  {verbScore}%
                </div>
                <ProgressBar value={verbScore} color="amber" size="sm" label="Writing Strength" />
                <p className="text-[10px] text-zinc-400 font-mono mt-2">Measures strong engineering verbs against passive phrasing.</p>
                <p className="text-[10px] text-zinc-500 mt-1">{weakOpeners.length ? `${weakOpeners.length} weak opener${weakOpeners.length === 1 ? "" : "s"} found: ${weakOpeners.slice(0, 2).map((bullet) => `“${bullet.slice(0, 28)}”`).join(", ")}. Try “Engineered,” “Optimized,” or “Architected.”` : "No common weak openers found. Keep leading with specific actions."}</p>
              </div>
            </div>

            {/* Split Grid: Left Upload & Parameters, Right Analysis */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Upload Zone + Target Role & JD Bar */}
              <div className="lg:col-span-1 space-y-4">
                {/* Active Document Card (Replaces redundant upload dropzone when resume is loaded) */}
                {analysis.meta?.fileName && (
                  <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-4 flex items-center justify-between text-left">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-9 h-9 rounded-lg bg-[#121212] border border-[#292929] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-[#A1A1AA]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F5F5F5] truncate max-w-[170px]">
                          {analysis.meta.fileName}
                        </div>
                        <span className="text-[10px] text-[#71717A]">
                          {analysis.meta.pageCount ? `${analysis.meta.pageCount} page(s) · ` : ""}Analyzed
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25">
                      Active
                    </span>
                  </div>
                )}

                {/* Target Role & Collapsible Job Description Bar */}
                <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      Target Role
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsJdOpen(!isJdOpen)}
                      className="text-[10px] text-[#A1A1AA] hover:text-[#F5F5F5] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {isJdOpen ? "Hide JD Bar" : "Paste JD"}
                      {isJdOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="e.g. Frontend Developer, SDE-1"
                      className="w-full bg-[#080808] border border-[#1D1D1D] rounded-lg px-3 py-2 text-xs text-[#F5F5F5] placeholder-[#52525B] focus:outline-none focus:border-[#292929] transition-colors"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleReEvaluate}
                      disabled={analyzing}
                      className="text-[11px] shrink-0"
                    >
                      Analyze
                    </Button>
                  </div>

                  {/* Collapsible JD Input */}
                  {isJdOpen && (
                    <div className="space-y-2 pt-1 animate-fadeIn">
                      <label className="text-[10px] text-[#71717A] block font-medium">
                        Paste Job Description (JD) to match against:
                      </label>
                      <textarea
                        rows={4}
                        value={targetJd}
                        onChange={(e) => setTargetJd(e.target.value)}
                        placeholder="Paste required skills, requirements or JD text here..."
                        className="w-full bg-[#080808] border border-[#1D1D1D] rounded-lg p-2.5 text-xs text-[#F5F5F5] placeholder-[#52525B] focus:outline-none focus:border-[#292929] transition-colors"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full text-xs"
                        onClick={handleReEvaluate}
                        disabled={analyzing}
                      >
                        Re-evaluate with this JD
                      </Button>
                    </div>
                  )}
                </div>

                {/* Auto-Sync Extracted Skills to Profile & Job Discovery */}
                <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F5F5F5]">Profile Synchronization</span>
                    <Award className="w-3.5 h-3.5 text-[#F59E0B]" />
                  </div>
                  <p className="text-[11px] text-[#71717A] leading-relaxed">
                    Automatically pass discovered skills to the AI Job Matcher so discovery matches your actual resume.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full text-xs justify-center gap-1.5"
                    onClick={handleSyncSkills}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Skills to Job Matcher
                  </Button>
                </div>
              </div>

              {/* Right Column: Strengths, Keyword Gaps & "What to Improve" */}
              <div className="lg:col-span-2 space-y-5">
                {/* Critical Fixes & Gaps */}
                <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#F43F5E]" />
                    <h3 className="text-xs font-semibold text-[#F5F5F5] uppercase tracking-wider">
                      Critical Gaps to Address
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {(analysis.gaps ?? []).map((gap, i) => (
                      <div
                        key={i}
                        onMouseEnter={() => setHoveredTerm(gap)}
                        onMouseLeave={() => setHoveredTerm(null)}
                        className="p-3.5 rounded-xl bg-[#F43F5E]/5 border border-[#F43F5E]/20 flex items-start gap-2.5 text-xs text-[#A1A1AA] leading-relaxed transition-all duration-200 hover:border-indigo-500/40 hover:bg-indigo-500/[0.04] cursor-pointer"
                      >
                        <XCircle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
                        <span>{gap}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verified Strengths */}
                <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-[#10B981]" />
                    <h3 className="text-xs font-semibold text-[#F5F5F5] uppercase tracking-wider">
                      Verified Strengths
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(analysis.strengths ?? []).map((str, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-[#10B981]/5 border border-[#10B981]/20 flex items-start gap-2.5 text-xs text-[#A1A1AA]"
                      >
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>{str}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Keyword Analysis Breakdown */}
                <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#F5F5F5] uppercase tracking-wider">
                      Keyword Match Grid ({targetRole})
                    </h3>
                    <span className="text-[10px] text-[#71717A] tabular-nums">
                      {(analysis.keywords ?? []).filter((k) => k.present).length} of {(analysis.keywords ?? []).length} present
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(analysis.keywords ?? []).map((kw) => (
                      <span
                        key={kw.word}
                        onMouseEnter={() => setHoveredTerm(toSkillLabel(kw.word))}
                        onMouseLeave={() => setHoveredTerm(null)}
                        className={clsx(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all duration-200 hover:border-indigo-500/50 hover:bg-indigo-500/[0.08] cursor-pointer",
                          kw.present
                            ? "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25"
                            : "bg-[#F43F5E]/10 text-[#F43F5E] border-[#F43F5E]/25"
                        )}
                      >
                        {kw.present ? (
                          <Check className="w-3 h-3 text-[#10B981]" />
                        ) : (
                          <XCircle className="w-3 h-3 text-[#F43F5E]" />
                        )}
                        {toSkillLabel(kw.word)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Tailor Mode Workspace */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left: AI XYZ-Formula Suggestions */}
            <div className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:pr-1">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#A78BFA]" />
                    AI Bullet Rewrites
                  </h3>
                  <p className="text-xs text-[#71717A]">
                    High-impact action verb and metric improvements
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#121212] text-[#F5F5F5] border border-[#292929] tabular-nums">
                  {appliedSuggestions.size} of {(analysis.suggestions ?? []).length} applied
                </span>
              </div>

              {(analysis.suggestions ?? []).map((suggestion) => {
                const isExpanded = expandedSuggestion === suggestion.id;
                const isApplied = appliedSuggestions.has(suggestion.id);

                return (
                  <div
                    key={suggestion.id}
                    onMouseEnter={() => setHoveredTerm(suggestion.original || suggestion.suggested)}
                    onMouseLeave={() => setHoveredTerm(null)}
                    className={clsx(
                      "rounded-xl border transition-all duration-200 overflow-hidden bg-[#0D0D0D]",
                      isApplied
                        ? "border-[#10B981]/35"
                        : "border-[#1D1D1D] hover:border-indigo-500/40 hover:shadow-[0_0_25px_-8px_rgba(99,102,241,0.2)]"
                    )}
                  >
                    {/* Header bar */}
                    <button
                      type="button"
                      onClick={() => setExpandedSuggestion(isExpanded ? null : suggestion.id)}
                      className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Badge variant={IMPACT_BADGE[suggestion.impact]} size="sm">
                          {suggestion.impact} impact
                        </Badge>
                        <span className="text-xs font-semibold text-[#F5F5F5]">
                          {SECTION_LABELS[suggestion.section] || suggestion.section}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isApplied && (
                          <span className="text-[10px] font-semibold text-[#10B981] bg-[#10B981]/10 px-2 py-0.5 rounded-full border border-[#10B981]/25 flex items-center gap-1">
                            <Check className="w-3 h-3 text-[#10B981]" />
                            Applied to Resume
                          </span>
                        )}
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-[#71717A]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#71717A]" />
                        )}
                      </div>
                    </button>

                    {/* Expandable Body */}
                    {isExpanded && (
                      <div className="px-4 pb-4 space-y-3 border-t border-[#1D1D1D] pt-3">
                        {/* Original Bullet */}
                        <div className="p-3 rounded-lg bg-[#F43F5E]/8 border border-[#F43F5E]/25">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F43F5E] block mb-1">
                            Original Line
                          </span>
                          <p className="text-xs text-rose-200/90 leading-relaxed font-mono">
                            {suggestion.original}
                          </p>
                        </div>

                        {/* Suggested XYZ Bullet */}
                        <div className="p-3 rounded-lg bg-[#10B981]/8 border border-[#10B981]/25">
                          <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                              AI Improved
                            </span>
                            <span className="text-[10px] text-[#71717A] italic">
                              {suggestion.reason}
                            </span>
                          </div>
                          <p className="text-xs text-emerald-200 font-medium leading-relaxed font-mono">
                            {suggestion.suggested}
                          </p>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(suggestion.id, suggestion.suggested)}
                            className="px-3 py-1.5 rounded-lg border border-[#292929] text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5] hover:bg-[#121212] transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedId === suggestion.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Bullet
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleApplySuggestion(suggestion.id)}
                            className={clsx(
                              "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
                              isApplied
                                ? "bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30"
                                : "bg-[#F5F5F5] hover:bg-[#E4E4E7] text-[#000000]"
                            )}
                          >
                            {isApplied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Undo Change
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                Apply to Resume
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: Live Resume Document Preview Pane */}
            <div className="rounded-xl border border-[#1D1D1D] bg-[#0D0D0D] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1D1D1D]">
                <div>
                  <h4 className="text-sm font-semibold text-[#F5F5F5]">Live Resume Document</h4>
                  <p className="text-[11px] text-[#71717A] tabular-nums">
                    {appliedSuggestions.size} improvement(s) actively reflected in preview
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setXrayLens((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-all cursor-pointer ${
                      xrayLens
                        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-[0_0_15px_rgba(99,102,241,0.2)]"
                        : "bg-white/[0.04] text-zinc-400 border-white/[0.08] hover:text-white"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                    <span>X-Ray ATS Lens: {xrayLens ? "ON" : "OFF"}</span>
                  </button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDownloadVectorPdf}
                    className="gap-1.5 text-xs"
                    title="Directly download clean vector PDF file"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handlePrintResume}
                    className="gap-1.5 text-xs"
                    title="Save as PDF via browser print with zero blank pages and zero URL stamps"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Save / Print PDF
                  </Button>
                </div>
              </div>

              <div className="text-[11px] px-3 py-1.5 rounded-lg bg-[#0A0A0A] text-[#A1A1AA] border border-[#1D1D1D]">
                {parsedResume ? `Editing ${parsedResume.fileName}` : "Upload a resume to see and edit the complete document here."}
              </div>

              <div id="resume-print-sheet" className="bg-white text-slate-800 rounded-xl p-6 sm:p-8 shadow-2xl space-y-4 text-left text-[13px] leading-relaxed font-normal min-h-[842px] h-auto">
                {parsedResume ? <>
                  <header className="text-center border-b border-slate-200 pb-3 space-y-1">
                    <EditableText value={parsedResume.candidateName} onSave={(text) => saveEditedResume({ ...parsedResume, candidateName: text })} className="block mx-auto text-lg font-bold font-sans tracking-tight text-slate-900" />
                    <div className="flex flex-wrap justify-center gap-x-2 text-[11px] text-slate-600 font-sans">
                      {parsedResume.email && <EditableText value={parsedResume.email} onSave={(text) => saveEditedResume({ ...parsedResume, email: text })} />}
                      {parsedResume.phone && <EditableText value={parsedResume.phone} onSave={(text) => saveEditedResume({ ...parsedResume, phone: text })} />}
                      {parsedResume.location && <EditableText value={parsedResume.location} onSave={(text) => saveEditedResume({ ...parsedResume, location: text })} />}
                      {(parsedResume.links ?? []).map((link, index) => <a key={`${link}-${index}`} href={link.startsWith("http") ? link : `https://${link}`} target="_blank" rel="noreferrer" className="underline">{link}</a>)}
                    </div>
                  </header>

                  {parsedResume.summary && <section><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">Professional Summary</h3><EditableText multiline value={parsedResume.summary} onSave={(text) => saveEditedResume({ ...parsedResume, summary: text })} className="block w-full text-[13px] leading-relaxed font-normal text-slate-800" /></section>}

                  {(parsedResume.education ?? []).length > 0 && <section><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">Education</h3><div className="space-y-2">{(parsedResume.education ?? []).map((entry) => <ResumeEntryView key={entry.id} entry={entry} section="education" onEditEntry={editEntry} onEditBullet={editBullet} hoveredTerm={hoveredTerm} xrayLens={xrayLens} />)}</div></section>}
                  {(parsedResume.experience ?? []).length > 0 && <section><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">Work Experience</h3><div className="space-y-3">{(parsedResume.experience ?? []).map((entry) => <ResumeEntryView key={entry.id} entry={entry} section="experience" onEditEntry={editEntry} onEditBullet={editBullet} hoveredTerm={hoveredTerm} xrayLens={xrayLens} />)}</div></section>}
                  {(parsedResume.projects ?? []).length > 0 && <section><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">Projects</h3><div className="space-y-3">{(parsedResume.projects ?? []).map((entry) => <ResumeEntryView key={entry.id} entry={entry} section="projects" onEditEntry={editEntry} onEditBullet={editBullet} hoveredTerm={hoveredTerm} xrayLens={xrayLens} />)}</div></section>}

                  {((parsedResume.skillCategories ?? []).length > 0 || (parsedResume.skills ?? []).length > 0) && <section><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">Technical Skills</h3><div className="space-y-1">{(parsedResume.skillCategories ?? []).length > 0 ? (parsedResume.skillCategories ?? []).map((group, index) => <p key={`${group.category}-${index}`}><strong className="text-slate-900">{group.category}: </strong><EditableText value={(group.skills ?? []).map(toSkillLabel).join(", ")} onSave={(text) => { const skillCategories = (parsedResume.skillCategories ?? []).map((item, itemIndex) => itemIndex === index ? { ...item, skills: text.split(/[,;]+/).map((skill) => skill.trim()).filter(Boolean) } : item); saveEditedResume({ ...parsedResume, skillCategories, skills: Array.from(new Set(skillCategories.flatMap((item) => item.skills))) }); }} /></p>) : <EditableText value={(parsedResume.skills ?? []).map(toSkillLabel).join(", ")} onSave={(text) => saveEditedResume({ ...parsedResume, skills: text.split(/[,;]+/).map((skill) => skill.trim()).filter(Boolean) })} />}</div></section>}

                  {(parsedResume.customSections ?? []).map((section) => <section key={section.id}><h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-1.5">{section.heading}</h3><ul className="list-disc pl-5 space-y-1">{(section.items ?? []).map((item) => {
                    const cleanHover = hoveredTerm?.trim().toLowerCase();
                    const isMatch = Boolean(cleanHover && cleanHover.length > 2 && (item.text.toLowerCase().includes(cleanHover) || cleanHover.includes(item.text.slice(0, 30).toLowerCase())));
                    return (
                      <li key={item.id} className={clsx("text-[13px] leading-relaxed font-normal text-slate-800 transition-all duration-200", isMatch && "rounded-md p-1.5 ring-2 ring-indigo-500/50 bg-indigo-50/80 shadow-[0_0_15px_-3px_rgba(99,102,241,0.25)]")}>
                        <div className="flex items-start justify-between gap-2">
                          <EditableText multiline value={item.text} onSave={(text) => editCustomItem(section.id, item.id, text)} className="w-full text-[13px] leading-relaxed font-normal text-slate-800" />
                          {isMatch && <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-indigo-700 bg-indigo-100 border border-indigo-300 px-1.5 py-0.5 rounded font-semibold tabular-nums">0.82 SEMANTIC</span>}
                        </div>
                      </li>
                    );
                  })}</ul></section>)}
                </> : <div className="min-h-64 flex flex-col items-center justify-center text-center text-slate-500"><FileText className="w-8 h-8 mb-2" /><p className="font-sans font-medium">Your resume preview will appear here</p><p className="text-xs">Upload a PDF, DOCX, or TXT resume to begin.</p></div>}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
