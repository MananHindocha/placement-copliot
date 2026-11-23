import fs from "fs";
import path from "path";
import os from "os";
import type { StudyPlanTask, StudyPlanStats } from "@/types/study-plan";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/client";

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "copilot-study-plan.json");

// In-Memory cache (keyed by userId)
const memoryStore = new Map<string, StudyPlanTask[]>();

const DEFAULT_DEMO_TASKS: StudyPlanTask[] = [
  {
    id: "task-seed-1",
    title: "Fixed-Point Currency & Precision Rounding",
    description: "Review banker's rounding algorithms and integer cent representation to avoid fractional penny drift.",
    roleId: "backend-engineer",
    skillTag: "Financial Math",
    priority: "critical",
    source: "code_comprehension",
    sourceMeta: {
      scenarioId: "ledgerflow",
      scenarioTitle: "LedgerFlow Distributed Payment Gateway",
      missedBugId: "lf-bug-1",
      missedBugTitle: "Fee Math Precision Truncation",
      verdict: "MISSED",
    },
    taskType: "concept_drill",
    estimatedMin: 15,
    dueInDays: 2,
    status: "pending",
    deepLinkRoute: "/interview/code-comprehension?scenario=ledgerflow",
    successCriteria: "Explain why Math.floor causes under-collection compared to Math.round.",
    addedByAgent: true,
    agentRationale: "Missed cent truncation defect during LedgerFlow payment simulation; fee calculation dropped precision.",
    createdAt: new Date().toISOString(),
  },
  {
    id: "task-seed-2",
    title: "Multi-Tenant Cache Partitioning & Namespace Isolation",
    description: "Design isolated Redis key prefixes combining tenantId and entity key to prevent cross-tenant data leaks.",
    roleId: "backend-engineer",
    skillTag: "Multi-Tenancy",
    priority: "high",
    source: "code_comprehension",
    sourceMeta: {
      scenarioId: "ledgerflow",
      scenarioTitle: "LedgerFlow Distributed Payment Gateway",
      missedBugId: "lf-bug-2",
      missedBugTitle: "Cross-Tenant Idempotency Key Collision",
      verdict: "PARTIAL_SYMPTOM_FIX",
    },
    taskType: "system_design",
    estimatedMin: 20,
    dueInDays: 3,
    status: "pending",
    deepLinkRoute: "/interview/code-comprehension?scenario=ledgerflow",
    successCriteria: "Implement namespaced cache keys in distributed lock coordinator.",
    addedByAgent: true,
    agentRationale: "Tenant A cached payment payload was erroneously returned to Tenant B due to unpartitioned idempotency key.",
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: "task-seed-3",
    title: "Double-Submit Cookie CSRF & Token TTL Validation",
    description: "Verify expiration timestamps on double-submit CSRF cookie pairs rather than relying solely on string equality.",
    roleId: "full-stack-sde",
    skillTag: "Session Security",
    priority: "critical",
    source: "code_comprehension",
    sourceMeta: {
      scenarioId: "session_vault",
      scenarioTitle: "SessionVault Distributed Auth & CSRF Guard",
      missedBugId: "sv-bug-1",
      missedBugTitle: "CSRF Expiration Timestamp Bypass",
      verdict: "MISSED",
    },
    taskType: "concept_drill",
    estimatedMin: 20,
    dueInDays: 1,
    status: "pending",
    deepLinkRoute: "/interview/code-comprehension?scenario=session_vault",
    successCriteria: "Reject expired CSRF tokens even when cookie and header match.",
    addedByAgent: true,
    agentRationale: "SessionVault CSRF test failed; expired tokens were accepted because timestamp map was unverified.",
    createdAt: new Date(Date.now() - 7200000).toISOString(),
  },
];

function loadLocalStore(): Map<string, StudyPlanTask[]> {
  if (memoryStore.size > 0) return memoryStore;

  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const data = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf-8"));
      for (const [userId, tasks] of Object.entries(data)) {
        memoryStore.set(userId, tasks as StudyPlanTask[]);
      }
    }
  } catch {
    // Ignore read errors
  }

  return memoryStore;
}

function saveLocalStore(): void {
  try {
    const obj: Record<string, StudyPlanTask[]> = {};
    for (const [userId, tasks] of memoryStore.entries()) {
      obj[userId] = tasks;
    }
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(obj, null, 2), "utf-8");
  } catch {
    // Ignore write errors
  }
}

export async function getStudyTasks(userId: string): Promise<StudyPlanTask[]> {
  const store = loadLocalStore();
  let userTasks = store.get(userId);

  if (!userTasks || userTasks.length === 0) {
    userTasks = [...DEFAULT_DEMO_TASKS];
    store.set(userId, userTasks);
    saveLocalStore();
  }

  return [...userTasks].sort((a, b) => {
    // Priority order: critical > high > medium
    const pWeight = { critical: 3, high: 2, medium: 1 };
    if (pWeight[b.priority] !== pWeight[a.priority]) {
      return pWeight[b.priority] - pWeight[a.priority];
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export async function addStudyTasks(userId: string, newTasks: StudyPlanTask[]): Promise<{ added: StudyPlanTask[]; total: number }> {
  const store = loadLocalStore();
  let existing = await getStudyTasks(userId);
  const added: StudyPlanTask[] = [];

  for (const t of newTasks) {
    // Deduplicate: check if a pending or in_progress task with the same missedBugId or title already exists
    const duplicate = existing.find(
      (e) =>
        e.status !== "completed" &&
        ((t.sourceMeta?.missedBugId && e.sourceMeta?.missedBugId === t.sourceMeta.missedBugId) ||
          e.title.toLowerCase() === t.title.toLowerCase())
    );

    if (!duplicate) {
      existing.unshift(t);
      added.push(t);
    } else {
      // Refresh priority/rationale if upgraded
      if (t.priority === "critical" && duplicate.priority !== "critical") {
        duplicate.priority = "critical";
      }
      duplicate.agentRationale = t.agentRationale || duplicate.agentRationale;
    }
  }

  store.set(userId, existing);
  saveLocalStore();

  return { added, total: existing.length };
}

export async function updateStudyTask(
  userId: string,
  taskId: string,
  updates: Partial<StudyPlanTask>
): Promise<StudyPlanTask | null> {
  const store = loadLocalStore();
  const existing = await getStudyTasks(userId);
  const task = existing.find((t) => t.id === taskId);
  if (!task) return null;

  Object.assign(task, updates);
  if (updates.status === "completed" && !task.completedAt) {
    task.completedAt = new Date().toISOString();
  } else if (updates.status !== "completed") {
    task.completedAt = undefined;
  }

  store.set(userId, existing);
  saveLocalStore();
  return task;
}

export async function deleteStudyTask(userId: string, taskId: string): Promise<boolean> {
  const store = loadLocalStore();
  let existing = await getStudyTasks(userId);
  const beforeLen = existing.length;
  existing = existing.filter((t) => t.id !== taskId);
  store.set(userId, existing);
  saveLocalStore();
  return existing.length < beforeLen;
}

export async function getStudyPlanStats(userId: string): Promise<StudyPlanStats> {
  const tasks = await getStudyTasks(userId);
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "completed").length;
  const pending = total - completed;
  const critical = tasks.filter((t) => t.priority === "critical" && t.status !== "completed").length;
  const agentAdded = tasks.filter((t) => t.addedByAgent).length;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const minutesRemaining = tasks
    .filter((t) => t.status !== "completed")
    .reduce((acc, curr) => acc + (curr.estimatedMin || 15), 0);

  return {
    totalTasks: total,
    completedTasks: completed,
    pendingTasks: pending,
    criticalTasks: critical,
    agentAddedTasks: agentAdded,
    completionRatePercent: rate,
    completionRate: rate,
    estimatedHoursRemaining: Math.round((minutesRemaining / 60) * 10) / 10,
  };
}
