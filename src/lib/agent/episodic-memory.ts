/**
 * Cross-Session Episodic Memory Store ($0 Offline-Safe)
 *
 * Implements persistent episodic memory across candidate interviews and planning sessions:
 * - Namespaces:
 *   - `interview_mistakes`: past concept failures, bluff risks, rushed bounds, missed edge cases.
 *   - `preferences`: preferred languages, architecture paradigms, target company culture notes.
 *   - `architecture_patterns`: single points of failure, missing caches/queues, scaling bottlenecks.
 *
 * Dual Backend:
 * - Primary: Supabase Postgres `agent_episodic_memories` + `match_episodic_memories` pgvector RPC.
 * - Fallback: Local `os.tmpdir()/placement-copilot-episodic-memories.json` with deterministic cosine search.
 */

import fs from "fs";
import os from "os";
import path from "path";
import { embedText, computeCosineSimilarity } from "@/lib/ml/semantic-matcher";
import { getOptionalSupabaseClient } from "@/lib/interview/server-helpers";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const LOCAL_MEMORIES_FILE = path.join(
  os.tmpdir(),
  "placement-copilot-episodic-memories.json"
);

export type MemoryNamespace =
  | "interview_mistakes"
  | "preferences"
  | "architecture_patterns";

export interface EpisodicMemoryItem {
  id: string;
  userId: string;
  namespace: MemoryNamespace;
  skillTag?: string;
  summary: string;
  evidence?: Record<string, any>;
  embedding?: number[];
  resolved: boolean;
  createdAt: string;
  similarity?: number;
}

interface LocalMemoryStore {
  memories: EpisodicMemoryItem[];
}

function readLocalMemoryStore(): LocalMemoryStore {
  try {
    if (fs.existsSync(LOCAL_MEMORIES_FILE)) {
      const raw = fs.readFileSync(LOCAL_MEMORIES_FILE, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("[episodic-memory] Error reading local memory file:", err);
  }
  return { memories: [] };
}

function writeLocalMemoryStore(store: LocalMemoryStore): void {
  try {
    fs.writeFileSync(LOCAL_MEMORIES_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.warn("[episodic-memory] Error writing local memory file:", err);
  }
}

/**
 * Stores a new episodic memory item with 768-dim dense embedding
 */
export async function storeEpisode(entry: {
  userId: string;
  namespace: MemoryNamespace;
  skillTag?: string;
  summary: string;
  evidence?: Record<string, any>;
  resolved?: boolean;
}): Promise<EpisodicMemoryItem> {
  const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  const { vector: embedding } = await embedText(entry.summary);

  const memoryItem: EpisodicMemoryItem = {
    id,
    userId: entry.userId,
    namespace: entry.namespace,
    skillTag: entry.skillTag,
    summary: entry.summary,
    evidence: entry.evidence || {},
    embedding,
    resolved: Boolean(entry.resolved),
    createdAt,
  };

  // 1. Write to local JSON store first
  try {
    const store = readLocalMemoryStore();
    store.memories.unshift(memoryItem);
    // Keep max 200 items locally
    if (store.memories.length > 200) {
      store.memories = store.memories.slice(0, 200);
    }
    writeLocalMemoryStore(store);
  } catch (err) {
    console.warn("[episodic-memory] Local write error:", err);
  }

  // 2. Persist to Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const supabase = getOptionalSupabaseClient();
      if (supabase) {
        await supabase.from("agent_episodic_memories").insert({
          id: memoryItem.id,
          user_id: memoryItem.userId,
          namespace: memoryItem.namespace,
          skill_tag: memoryItem.skillTag,
          summary: memoryItem.summary,
          evidence: memoryItem.evidence,
          embedding: memoryItem.embedding,
          resolved: memoryItem.resolved,
          created_at: memoryItem.createdAt,
        });
      }
    } catch (err) {
      console.warn("[episodic-memory] Supabase insert warning (offline fallback active):", err);
    }
  }

  return memoryItem;
}

/**
 * Recalls the top-K semantic episodes matching a query for a user
 */
export async function recallEpisodes(
  userId: string,
  queryText: string,
  namespaces?: MemoryNamespace[],
  topK = 4
): Promise<EpisodicMemoryItem[]> {
  const cleanQuery = queryText.trim();
  if (!cleanQuery) return [];

  const { vector: queryVector } = await embedText(cleanQuery);

  // 1. Try Supabase RPC first if configured
  if (isSupabaseConfigured()) {
    try {
      const supabase = getOptionalSupabaseClient();
      if (supabase) {
        const { data, error } = await supabase.rpc("match_episodic_memories", {
          query_user_id: userId,
          query_namespace: namespaces && namespaces.length === 1 ? namespaces[0] : null,
          query_embedding: queryVector,
          match_count: topK,
        });

        if (!error && Array.isArray(data) && data.length > 0) {
          const mapped: EpisodicMemoryItem[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            namespace: row.namespace,
            skillTag: row.skill_tag,
            summary: row.summary,
            evidence: row.evidence,
            resolved: row.resolved,
            createdAt: row.created_at,
            similarity: Number((row.similarity ?? 0).toFixed(4)),
          }));

          if (namespaces && namespaces.length > 1) {
            return mapped.filter((m) => namespaces.includes(m.namespace));
          }
          return mapped;
        }
      }
    } catch (err) {
      console.warn("[episodic-memory] Supabase RPC fallback to local search:", err);
    }
  }

  // 2. Fallback: Pure TypeScript in-memory vector cosine similarity search
  const store = readLocalMemoryStore();
  const candidates = store.memories.filter((m) => {
    if (m.userId !== userId && m.userId !== "guest-demo-user") return false;
    if (namespaces && namespaces.length > 0 && !namespaces.includes(m.namespace)) return false;
    return true;
  });

  const scored = candidates.map((item) => {
    let sim = 0;
    if (item.embedding && item.embedding.length === queryVector.length) {
      sim = computeCosineSimilarity(queryVector, item.embedding);
    }
    return {
      ...item,
      similarity: Number(sim.toFixed(4)),
    };
  });

  scored.sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0));
  return scored.slice(0, topK);
}

/**
 * Marks a prior mistake episode as resolved once the candidate demonstrates mastery
 */
export async function markEpisodeResolved(episodeId: string): Promise<boolean> {
  // Update local store
  try {
    const store = readLocalMemoryStore();
    const item = store.memories.find((m) => m.id === episodeId);
    if (item) {
      item.resolved = true;
      writeLocalMemoryStore(store);
    }
  } catch (err) {
    console.warn("[episodic-memory] Error updating local memory resolution:", err);
  }

  // Update Supabase
  if (isSupabaseConfigured()) {
    try {
      const supabase = getOptionalSupabaseClient();
      if (supabase) {
        await supabase
          .from("agent_episodic_memories")
          .update({ resolved: true })
          .eq("id", episodeId);
      }
    } catch (err) {
      console.warn("[episodic-memory] Supabase resolve warning:", err);
    }
  }

  return true;
}
