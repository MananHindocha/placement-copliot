export type StudyPlanTaskPriority = "critical" | "high" | "medium";

export type StudyPlanTaskSource =
  | "code_comprehension"
  | "interview_bluff"
  | "system_design_spof"
  | "supervisor_mission"
  | "manual";

export type StudyPlanTaskType =
  | "concept_drill"
  | "code_lab_retry"
  | "dsa"
  | "system_design"
  | "reading";

export type StudyPlanTaskStatus = "pending" | "in_progress" | "completed";

export interface StudyPlanTaskSourceMeta {
  scenarioId?: string;
  scenarioTitle?: string;
  missedBugId?: string;
  missedBugTitle?: string;
  verdict?: "MISSED" | "PARTIAL_SYMPTOM_FIX" | "WEAK_EXPLANATION" | "LOW_AI_FLUENCY";
}

export interface StudyPlanTask {
  id: string;
  title: string;
  description: string;
  roleId: string;
  skillTag: string;
  priority: StudyPlanTaskPriority;
  source: StudyPlanTaskSource;
  sourceMeta?: StudyPlanTaskSourceMeta;
  taskType: StudyPlanTaskType;
  estimatedMin: number;
  dueInDays: number;
  status: StudyPlanTaskStatus;
  deepLinkRoute: string;
  successCriteria: string;
  addedByAgent: boolean;
  agentRationale: string;
  createdAt: string;
  completedAt?: string;
}

export interface StudyPlanStats {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  criticalTasks: number;
  agentAddedTasks: number;
  completionRatePercent: number;
  completionRate?: number;
  estimatedHoursRemaining: number;
}
