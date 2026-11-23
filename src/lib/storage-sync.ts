"use client";

import { KANBAN_CARDS, READINESS_MILESTONES, INTERVIEW_SESSIONS, ACTIVITIES } from "@/lib/mock-data";
import type { KanbanCard, ReadinessMilestone, InterviewSession, Activity, ResumeAnalysis, ParsedResumeDocument } from "@/types";

export const STORAGE_KEYS = {
  REAL_RESUME: "copilot_real_resume_v1",
  APPLICATIONS: "copilot_applications_v1",
  RESUME_WORKSPACE: "copilot_latest_resume_analysis",
  INTERVIEWS: "copilot_interview_sessions_v1",
  READINESS: "copilot_readiness_tasks_v1",
  ACTIVITIES: "copilot_activity_feed_v1",
} as const;

export interface RealParsedResume {
  fileName: string;
  candidateName: string;
  inferredTargetRoles: string[];
  atsScore: number;
  projectsCount: number;
  projects: Array<{ name: string; techStack: string[]; summary: string }>;
  skills: Array<{ name: string; strength: "Verified Strong" | "Good Foundation" | "Needs Practice"; reason: string }>;
  missingRecommendedSkills: Array<{ skill: string; whyNeeded: string; targetRole: string }>;
  bulletImprovements: Array<{
    originalBullet: string;
    improvedBullet: string;
    projectName: string;
    atsBoost: number;
    applied?: boolean;
  }>;
  parsedAt: string;
  rawText?: string;
}

export interface StoredResumeWorkspace {
  analysis: ResumeAnalysis;
  editableResume: ParsedResumeDocument | null;
  appliedSuggestionIds: string[];
  userId: string | null;
  fileName?: string;
  updatedAt?: string;
}

export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

let isDispatchingUpdate = false;
export function dispatchCopilotUpdate(source: string): void {
  if (!isBrowser()) return;
  setTimeout(() => {
    if (isDispatchingUpdate) return;
    try {
      isDispatchingUpdate = true;
      window.dispatchEvent(new CustomEvent("copilot-data-updated", { detail: { source, timestamp: Date.now() } }));
    } catch {
      window.dispatchEvent(new Event("copilot-data-updated"));
    } finally {
      isDispatchingUpdate = false;
    }
  }, 0);
}

// ─── Reactive Agent Trigger Dispatcher ───────────────────────────────────────

const recentEventTriggers = new Map<string, number>();

export type ReactiveCopilotEvent =
  | { type: "INTERVIEW_BLUFF_DETECTED"; skillName: string; claimedLevel: string; score: number }
  | { type: "JOB_MOVED_TO_INTERVIEW"; company: string; role: string; jobId?: string }
  | { type: "BIOMETRIC_GAZE_ALERT"; lowEyeContactSessions: number; avgEyeScore: number }
  | { type: "NEW_RESUME_UPLOADED"; fileName: string; atsScore?: number };

export async function dispatchReactiveAgentTrigger(event: ReactiveCopilotEvent): Promise<void> {
  if (!isBrowser()) return;

  const dedupKey = `${event.type}:${JSON.stringify(event)}`;
  const now = Date.now();
  const lastTime = recentEventTriggers.get(dedupKey) || 0;
  if (now - lastTime < 1500) {
    return;
  }
  recentEventTriggers.set(dedupKey, now);

  window.dispatchEvent(new CustomEvent("copilot-agent-event", { detail: event }));

  try {
    let payload: Record<string, unknown> = {};

    switch (event.type) {
      case "JOB_MOVED_TO_INTERVIEW":
        payload = {
          triggerType: "KANBAN_MOVED_TO_INTERVIEW",
          entityId: event.jobId || `job-${event.company.toLowerCase()}`,
          metadata: { company: event.company, role: event.role, jobId: event.jobId },
          goalPrompt: `Synthesize comprehensive company prep pack for ${event.company} (${event.role})`,
        };
        break;

      case "INTERVIEW_BLUFF_DETECTED":
        payload = {
          triggerType: "MOCK_INTERVIEW_COMPLETED",
          entityId: `skill-${event.skillName.toLowerCase()}`,
          metadata: { skillName: event.skillName, claimedLevel: event.claimedLevel, score: event.score },
          goalPrompt: `Remediate bluff risk for ${event.skillName}: draft resume softening diff and 5-min drill`,
        };
        break;

      case "BIOMETRIC_GAZE_ALERT":
        payload = {
          triggerType: "PORTFOLIO_OPTIMIZATION_REQUESTED",
          entityId: "biometric-calibration",
          metadata: { avgEyeScore: event.avgEyeScore, sessionsCount: event.lowEyeContactSessions },
          goalPrompt: `Queue camera and posture calibration drill for ${event.avgEyeScore}% eye contact`,
        };
        break;

      case "NEW_RESUME_UPLOADED":
        payload = {
          triggerType: "RESUME_UPLOADED_BOOTSTRAP",
          entityId: event.fileName,
          metadata: { fileName: event.fileName, atsScore: event.atsScore },
          goalPrompt: `Re-score job market matches against newly parsed resume ${event.fileName}`,
        };
        break;
    }

    await fetch("/api/agent/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    dispatchCopilotUpdate("agent_action_queued");
  } catch (err) {
    console.warn("[storage-sync] Failed to dispatch reactive agent trigger:", err);
  }
}

// ─── Real Resume Storage (Step 1 & 2) ────────────────────────────────────────

export function getStoredRealResume(): RealParsedResume | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.REAL_RESUME);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.skills) {
      return parsed as RealParsedResume;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredRealResume(resume: RealParsedResume | null): void {
  if (!isBrowser()) return;
  try {
    if (!resume) {
      window.localStorage.removeItem(STORAGE_KEYS.REAL_RESUME);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.REAL_RESUME, JSON.stringify(resume));
    }
    dispatchCopilotUpdate("real_resume");
  } catch (err) {
    console.warn("[storage-sync] Failed to save real resume:", err);
  }
}

export function clearAllCopilotState(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.REAL_RESUME);
    window.localStorage.removeItem(STORAGE_KEYS.APPLICATIONS);
    window.localStorage.removeItem(STORAGE_KEYS.READINESS);
    window.localStorage.removeItem(STORAGE_KEYS.RESUME_WORKSPACE);
    window.localStorage.removeItem(STORAGE_KEYS.INTERVIEWS);
    window.sessionStorage.removeItem("copilot_target_jd_handoff");
    dispatchCopilotUpdate("reset");
  } catch (err) {
    console.warn("[storage-sync] Failed to clear copilot state:", err);
  }
}

// ─── Applications (Kanban) Storage ───────────────────────────────────────────

export const BOOTSTRAP_KANBAN_APPLICATIONS: KanbanCard[] = [];

export function getStoredApplications(): KanbanCard[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
}

export function setStoredApplications(cards: KanbanCard[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(cards));
    dispatchCopilotUpdate("applications");
  } catch (err) {
    console.warn("[storage-sync] Failed to save applications:", err);
  }
}
export const saveStoredApplications = setStoredApplications;

// ─── Readiness Tasks Storage ─────────────────────────────────────────────────

export const BOOTSTRAP_READINESS_MILESTONES: ReadinessMilestone[] = [];

export function getStoredReadinessMilestones(): ReadinessMilestone[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.READINESS);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
}

export function setStoredReadinessMilestones(milestones: ReadinessMilestone[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.READINESS, JSON.stringify(milestones));
    dispatchCopilotUpdate("readiness");
  } catch (err) {
    console.warn("[storage-sync] Failed to save readiness milestones:", err);
  }
}
export const saveStoredReadinessMilestones = setStoredReadinessMilestones;

// ─── Interview Sessions Storage ──────────────────────────────────────────────

export function getStoredInterviewSessions(): InterviewSession[] {
  if (!isBrowser()) return [...INTERVIEW_SESSIONS];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.INTERVIEWS);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEYS.INTERVIEWS, JSON.stringify(INTERVIEW_SESSIONS));
      return [...INTERVIEW_SESSIONS];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...INTERVIEW_SESSIONS];
  } catch {
    return [...INTERVIEW_SESSIONS];
  }
}

export function setStoredInterviewSessions(sessions: InterviewSession[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.INTERVIEWS, JSON.stringify(sessions));
    dispatchCopilotUpdate("interviews");
  } catch (err) {
    console.warn("[storage-sync] Failed to save interview sessions:", err);
  }
}

// ─── Resume Analysis Storage ─────────────────────────────────────────────────

export function getStoredResumeWorkspace(): StoredResumeWorkspace | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.RESUME_WORKSPACE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.analysis) {
      return parsed as StoredResumeWorkspace;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredResumeWorkspace(workspace: StoredResumeWorkspace): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.RESUME_WORKSPACE, JSON.stringify(workspace));
    dispatchCopilotUpdate("resume");
  } catch (err) {
    console.warn("[storage-sync] Failed to save resume workspace:", err);
  }
}
export const saveStoredResumeWorkspace = setStoredResumeWorkspace as any;

// ─── Activity Feed Storage & Logger ──────────────────────────────────────────

export function getStoredActivities(): Activity[] {
  if (!isBrowser()) return [...ACTIVITIES];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.ACTIVITIES);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(ACTIVITIES));
      return [...ACTIVITIES];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...ACTIVITIES];
  } catch {
    return [...ACTIVITIES];
  }
}

export function logActivity(activity: Omit<Activity, "id" | "timestamp">): void {
  if (!isBrowser()) return;
  try {
    const current = getStoredActivities();
    const newEntry: Activity = {
      ...activity,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: "Just now",
    };
    const updated = [newEntry, ...current].slice(0, 30); // Keep latest 30
    window.localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(updated));
    dispatchCopilotUpdate("activity");
  } catch (err) {
    console.warn("[storage-sync] Failed to log activity:", err);
  }
}

