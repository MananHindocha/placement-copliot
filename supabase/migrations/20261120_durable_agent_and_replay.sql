-- ==============================================================================
-- Placement Co-pilot: Durable LangGraph Checkpoints, Episodic Memory & Session Replays
-- Migration: 20261120_durable_agent_and_replay.sql
-- ==============================================================================

-- 1. Enable pgvector extension for dense embedding similarity
CREATE EXTENSION IF NOT EXISTS vector;

-- ==============================================================================
-- 2. LangGraph Checkpoints Table
-- Durable multi-day mission checkpoints supporting interrupt() and Command(resume=...)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.langgraph_checkpoints (
  thread_id TEXT NOT NULL,
  checkpoint_ns TEXT NOT NULL DEFAULT '',
  checkpoint_id TEXT NOT NULL,
  parent_checkpoint_id TEXT,
  checkpoint JSONB NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'interrupted', 'completed')),
  pending_interrupt JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoints_thread ON public.langgraph_checkpoints(thread_id, status);
CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoints_updated ON public.langgraph_checkpoints(updated_at DESC);

-- Enable RLS
ALTER TABLE public.langgraph_checkpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read/write on checkpoints for all users"
  ON public.langgraph_checkpoints FOR ALL
  USING (true)
  WITH CHECK (true);

-- ==============================================================================
-- 3. Agent Episodic Memories Table
-- Cross-session memory store for interview mistakes, user preferences & architecture patterns
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.agent_episodic_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  namespace TEXT NOT NULL CHECK (namespace IN ('interview_mistakes', 'preferences', 'architecture_patterns')),
  skill_tag TEXT,
  summary TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(768),
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_episodic_memories_user_ns
  ON public.agent_episodic_memories(user_id, namespace, resolved);

CREATE INDEX IF NOT EXISTS idx_agent_episodic_memories_created
  ON public.agent_episodic_memories(created_at DESC);

-- Vector index for cosine similarity search (IVFFlat with fallback to HNSW if supported)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_agent_episodic_memories_embedding'
  ) THEN
    BEGIN
      CREATE INDEX idx_agent_episodic_memories_embedding
        ON public.agent_episodic_memories
        USING hnsw (embedding vector_cosine_ops);
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        CREATE INDEX idx_agent_episodic_memories_embedding
          ON public.agent_episodic_memories
          USING ivfflat (embedding vector_cosine_ops) WITH (lists = 20);
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'Vector index could not be created; fallback to sequential scan is supported.';
      END;
    END;
  END IF;
END $$;

ALTER TABLE public.agent_episodic_memories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read/write on episodic memories for all users"
  ON public.agent_episodic_memories FOR ALL
  USING (true)
  WITH CHECK (true);

-- Match episodic memories RPC with cosine similarity
CREATE OR REPLACE FUNCTION match_episodic_memories(
  query_user_id TEXT,
  query_namespace TEXT,
  query_embedding vector(768),
  match_count INT DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  user_id TEXT,
  namespace TEXT,
  skill_tag TEXT,
  summary TEXT,
  evidence JSONB,
  resolved BOOLEAN,
  created_at TIMESTAMPTZ,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id,
    m.user_id,
    m.namespace,
    m.skill_tag,
    m.summary,
    m.evidence,
    m.resolved,
    m.created_at,
    CASE
      WHEN m.embedding IS NOT NULL AND query_embedding IS NOT NULL
      THEN 1 - (m.embedding <=> query_embedding)
      ELSE 0.0
    END AS similarity
  FROM public.agent_episodic_memories m
  WHERE m.user_id = query_user_id
    AND (query_namespace IS NULL OR m.namespace = query_namespace)
  ORDER BY
    CASE
      WHEN m.embedding IS NOT NULL AND query_embedding IS NOT NULL
      THEN (m.embedding <=> query_embedding)
      ELSE 1.0
    END ASC,
    m.created_at DESC
  LIMIT match_count;
END;
$$;

-- ==============================================================================
-- 4. Interview Session Replays Table
-- Synchronized multimodal telemetry, transcripts, and Bar-Raiser answer rewrites
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.interview_session_replays (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role_title TEXT,
  company TEXT,
  mode TEXT,
  duration_sec INT NOT NULL DEFAULT 0,
  overall_score NUMERIC,
  avg_confidence NUMERIC,
  frames JSONB NOT NULL DEFAULT '[]'::jsonb,
  debrief_summary JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_replays_user ON public.interview_session_replays(user_id, created_at DESC);

ALTER TABLE public.interview_session_replays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read/write on session replays for all users"
  ON public.interview_session_replays FOR ALL
  USING (true)
  WITH CHECK (true);
