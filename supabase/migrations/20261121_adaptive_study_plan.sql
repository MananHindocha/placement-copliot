-- Migration: 20261121_adaptive_study_plan.sql
-- Subsystem: Adaptive Study Plan & Agentic Missed-Case Feedback Loop (placement-copilot)

CREATE TABLE IF NOT EXISTS public.study_plan_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  role_id TEXT NOT NULL,
  skill_tag TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium')) DEFAULT 'high',
  source TEXT NOT NULL CHECK (source IN ('code_comprehension', 'interview_bluff', 'system_design_spof', 'supervisor_mission', 'manual')) DEFAULT 'code_comprehension',
  source_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  task_type TEXT NOT NULL CHECK (task_type IN ('concept_drill', 'code_lab_retry', 'dsa', 'system_design', 'reading')) DEFAULT 'concept_drill',
  estimated_min INTEGER NOT NULL DEFAULT 20,
  due_in_days INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL CHECK (status IN ('pending', 'in_progress', 'completed')) DEFAULT 'pending',
  deep_link_route TEXT NOT NULL DEFAULT '/readiness',
  success_criteria TEXT NOT NULL DEFAULT '',
  added_by_agent BOOLEAN NOT NULL DEFAULT true,
  agent_rationale TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Indexes for swift filtering by user and status
CREATE INDEX IF NOT EXISTS idx_study_plan_user_status ON public.study_plan_tasks(user_id, status);
CREATE INDEX IF NOT EXISTS idx_study_plan_created ON public.study_plan_tasks(created_at DESC);

-- Enable RLS
ALTER TABLE public.study_plan_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read study_plan_tasks" ON public.study_plan_tasks FOR SELECT USING (true);
CREATE POLICY "Public write study_plan_tasks" ON public.study_plan_tasks FOR ALL USING (true);
