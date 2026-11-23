-- Migration: 20261121_compete_arena.sql
-- Subsystem: Peer Competition & Placement Squad Arena (placement-copilot)

-- 1. Compete User Profiles
CREATE TABLE IF NOT EXISTS public.compete_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  elo_rating INTEGER NOT NULL DEFAULT 1200,
  division TEXT NOT NULL DEFAULT 'Silver',
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Compete Friendships / Squad Roster
CREATE TABLE IF NOT EXISTS public.compete_friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  friend_user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'BLOCKED')) DEFAULT 'ACCEPTED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_friendship UNIQUE (user_id, friend_user_id)
);

-- 3. Compete Arena Rooms
CREATE TABLE IF NOT EXISTS public.compete_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(6) NOT NULL UNIQUE,
  mode TEXT NOT NULL CHECK (mode IN ('DSA_SPEED_DUEL', 'AI_DEBUG_SPRINT', 'READINESS_GAUNTLET')),
  problem_id TEXT NOT NULL,
  problem_title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('WAITING', 'COUNTDOWN', 'IN_PROGRESS', 'COMPLETED', 'ABORTED')) DEFAULT 'WAITING',
  host_user_id TEXT NOT NULL,
  max_participants INTEGER NOT NULL DEFAULT 4,
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  winner_user_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for lightning queries
CREATE INDEX IF NOT EXISTS idx_compete_profiles_elo ON public.compete_profiles(elo_rating DESC);
CREATE INDEX IF NOT EXISTS idx_compete_rooms_code ON public.compete_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_compete_rooms_status ON public.compete_rooms(status);
CREATE INDEX IF NOT EXISTS idx_compete_friendships_user ON public.compete_friendships(user_id);

-- Enable RLS
ALTER TABLE public.compete_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compete_friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compete_rooms ENABLE ROW LEVEL SECURITY;

-- Permissive public policies for authenticated/anon app usage
CREATE POLICY "Public read compete_profiles" ON public.compete_profiles FOR SELECT USING (true);
CREATE POLICY "Public upsert compete_profiles" ON public.compete_profiles FOR ALL USING (true);

CREATE POLICY "Public read compete_friendships" ON public.compete_friendships FOR SELECT USING (true);
CREATE POLICY "Public insert compete_friendships" ON public.compete_friendships FOR ALL USING (true);

CREATE POLICY "Public read compete_rooms" ON public.compete_rooms FOR SELECT USING (true);
CREATE POLICY "Public upsert compete_rooms" ON public.compete_rooms FOR ALL USING (true);
