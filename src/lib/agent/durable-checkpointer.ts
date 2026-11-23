/**
 * Hybrid Supabase + os.tmpdir() Durable LangGraph Checkpointer ($0 Offline-Safe)
 *
 * Implements a durable BaseCheckpointSaver backed by:
 * 1. Primary: Supabase Postgres `langgraph_checkpoints` table.
 * 2. Fallback: Local `os.tmpdir()/placement-copilot-langgraph-checkpoints.json` when Supabase is offline/unconfigured.
 *
 * Enables multi-day agent missions paused at `interrupt()` gates and resumed via `Command(resume=...)`.
 */

import fs from "fs";
import os from "os";
import path from "path";
import {
  MemorySaver,
  type Checkpoint,
  type CheckpointMetadata,
  type CheckpointTuple,
  type CheckpointListOptions,
  type PendingWrite,
} from "@langchain/langgraph-checkpoint";
import type { RunnableConfig } from "@langchain/core/runnables";
import { getOptionalSupabaseClient } from "@/lib/interview/server-helpers";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const LOCAL_CHECKPOINT_FILE = path.join(
  os.tmpdir(),
  "placement-copilot-langgraph-checkpoints.json"
);

export interface PausedThreadInfo {
  threadId: string;
  missionTitle: string;
  proposedActionsCount: number;
  summary: string;
  createdAt: string;
  status: "active" | "interrupted" | "completed";
  interruptPayload?: any;
}

interface LocalCheckpointStore {
  checkpoints: Record<string, {
    thread_id: string;
    checkpoint_ns: string;
    checkpoint_id: string;
    parent_checkpoint_id?: string;
    checkpoint: any;
    metadata: any;
    status: "active" | "interrupted" | "completed";
    pending_interrupt?: any;
    updated_at: string;
  }>;
  writes: Record<string, any[]>;
}

function readLocalCheckpointStore(): LocalCheckpointStore {
  try {
    if (fs.existsSync(LOCAL_CHECKPOINT_FILE)) {
      const raw = fs.readFileSync(LOCAL_CHECKPOINT_FILE, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("[durable-checkpointer] Error reading local checkpoint file:", err);
  }
  return { checkpoints: {}, writes: {} };
}

function writeLocalCheckpointStore(store: LocalCheckpointStore): void {
  try {
    fs.writeFileSync(LOCAL_CHECKPOINT_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.warn("[durable-checkpointer] Error writing local checkpoint file:", err);
  }
}

export class HybridSupabaseCheckpointer extends MemorySaver {
  private hasWarnedSupabase = false;

  private makeKey(threadId: string, checkpointNs: string, checkpointId: string): string {
    return `${threadId}:${checkpointNs || ""}:${checkpointId}`;
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const threadId = config.configurable?.thread_id;
    const checkpointNs = config.configurable?.checkpoint_ns ?? "";
    const checkpointId = config.configurable?.checkpoint_id;

    if (!threadId) return undefined;

    // 1. Try in-memory state first
    const memoryTuple = await super.getTuple(config);
    if (memoryTuple) {
      return memoryTuple;
    }

    // 2. Try loading from Supabase
    if (isSupabaseConfigured()) {
      try {
        const supabase = getOptionalSupabaseClient();
        if (supabase) {
          let query = supabase
            .from("langgraph_checkpoints")
            .select("*")
            .eq("thread_id", threadId)
            .eq("checkpoint_ns", checkpointNs);

          if (checkpointId) {
            query = query.eq("checkpoint_id", checkpointId);
          } else {
            query = query.order("updated_at", { ascending: false }).limit(1);
          }

          const { data, error } = await query;
          if (!error && data && data.length > 0) {
            const row = data[0];
            const cp = row.checkpoint as Checkpoint;
            const meta = (row.metadata || {}) as CheckpointMetadata;

            // Seed into in-memory store
            await super.put(
              {
                configurable: {
                  thread_id: threadId,
                  checkpoint_ns: checkpointNs,
                  checkpoint_id: row.checkpoint_id,
                },
              },
              cp,
              meta
            );

            return super.getTuple({
              configurable: {
                thread_id: threadId,
                checkpoint_ns: checkpointNs,
                checkpoint_id: row.checkpoint_id,
              },
            });
          }
        }
      } catch (err) {
        if (!this.hasWarnedSupabase) {
          console.warn("[durable-checkpointer] Supabase getTuple fallback to local:", err);
          this.hasWarnedSupabase = true;
        }
      }
    }

    // 3. Fallback to local JSON store
    const localStore = readLocalCheckpointStore();
    const matching = Object.values(localStore.checkpoints).filter(
      (c) => c.thread_id === threadId && (c.checkpoint_ns ?? "") === checkpointNs
    );

    if (matching.length > 0) {
      const selected = checkpointId
        ? matching.find((c) => c.checkpoint_id === checkpointId) || matching[matching.length - 1]
        : matching.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];

      if (selected) {
        await super.put(
          {
            configurable: {
              thread_id: threadId,
              checkpoint_ns: checkpointNs,
              checkpoint_id: selected.checkpoint_id,
            },
          },
          selected.checkpoint,
          selected.metadata
        );

        return super.getTuple({
          configurable: {
            thread_id: threadId,
            checkpoint_ns: checkpointNs,
            checkpoint_id: selected.checkpoint_id,
          },
        });
      }
    }

    return undefined;
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): Promise<RunnableConfig> {
    // Write to in-memory first
    const savedConfig = await super.put(config, checkpoint, metadata);

    const threadId = config.configurable?.thread_id;
    const checkpointNs = config.configurable?.checkpoint_ns ?? "";
    const checkpointId = checkpoint.id;
    const parentCheckpointId = config.configurable?.checkpoint_id;

    if (!threadId || !checkpointId) {
      return savedConfig;
    }

    // Determine status & pending interrupt
    let status: "active" | "interrupted" | "completed" = "active";
    let pendingInterrupt: any = null;

    // Check if checkpoint has interrupt values
    const channelValues = checkpoint.channel_values as Record<string, any> | undefined;
    if (channelValues) {
      if (channelValues.__interrupt__) {
        status = "interrupted";
        pendingInterrupt = channelValues.__interrupt__;
      }
    }

    const payload = {
      thread_id: threadId,
      checkpoint_ns: checkpointNs,
      checkpoint_id: checkpointId,
      parent_checkpoint_id: parentCheckpointId,
      checkpoint,
      metadata,
      status,
      pending_interrupt: pendingInterrupt,
      updated_at: new Date().toISOString(),
    };

    // 1. Persist to local JSON store
    try {
      const store = readLocalCheckpointStore();
      const key = this.makeKey(threadId, checkpointNs, checkpointId);
      store.checkpoints[key] = payload;
      writeLocalCheckpointStore(store);
    } catch (localErr) {
      console.warn("[durable-checkpointer] Local store write failed:", localErr);
    }

    // 2. Persist to Supabase if configured
    if (isSupabaseConfigured()) {
      try {
        const supabase = getOptionalSupabaseClient();
        if (supabase) {
          await supabase.from("langgraph_checkpoints").upsert(payload, {
            onConflict: "thread_id,checkpoint_ns,checkpoint_id",
          });
        }
      } catch (dbErr) {
        if (!this.hasWarnedSupabase) {
          console.warn("[durable-checkpointer] Supabase upsert fallback active:", dbErr);
          this.hasWarnedSupabase = true;
        }
      }
    }

    return savedConfig;
  }

  async putWrites(
    config: RunnableConfig,
    writes: PendingWrite[],
    taskId: string,
    taskPath?: string
  ): Promise<void> {
    await super.putWrites(config, writes, taskId, taskPath);

    const threadId = config.configurable?.thread_id;
    if (!threadId) return;

    try {
      const store = readLocalCheckpointStore();
      const existing = store.writes[threadId] || [];
      store.writes[threadId] = [
        ...existing,
        ...writes.map(([channel, value]) => ({ channel, value, taskId, taskPath, timestamp: new Date().toISOString() })),
      ];
      writeLocalCheckpointStore(store);
    } catch {
      // Ignore write store error
    }
  }
}

let checkpointerSingleton: HybridSupabaseCheckpointer | null = null;

export function getHybridCheckpointer(): HybridSupabaseCheckpointer {
  if (!checkpointerSingleton) {
    checkpointerSingleton = new HybridSupabaseCheckpointer();
  }
  return checkpointerSingleton;
}

/**
 * Lists threads currently paused on an interrupt() awaiting human sign-off
 */
export async function listPausedThreads(userId?: string): Promise<PausedThreadInfo[]> {
  const pausedList: PausedThreadInfo[] = [];
  const seenThreads = new Set<string>();

  // 1. Check Supabase first
  if (isSupabaseConfigured()) {
    try {
      const supabase = getOptionalSupabaseClient();
      if (supabase) {
        const { data, error } = await supabase
          .from("langgraph_checkpoints")
          .select("*")
          .eq("status", "interrupted")
          .order("updated_at", { ascending: false })
          .limit(20);

        if (!error && data) {
          for (const row of data) {
            if (seenThreads.has(row.thread_id)) continue;
            seenThreads.add(row.thread_id);

            const interruptData = row.pending_interrupt?.[0]?.value || row.pending_interrupt || {};
            pausedList.push({
              threadId: row.thread_id,
              missionTitle: interruptData.missionTitle || `Thread ${row.thread_id.slice(0, 10)}`,
              proposedActionsCount: Array.isArray(interruptData.proposedActions)
                ? interruptData.proposedActions.length
                : 0,
              summary: interruptData.summary || "Paused at Human Approval Gate awaiting sign-off.",
              createdAt: row.updated_at,
              status: "interrupted",
              interruptPayload: interruptData,
            });
          }
        }
      }
    } catch (err) {
      console.warn("[durable-checkpointer] Error querying Supabase paused threads:", err);
    }
  }

  // 2. Merge local JSON store
  try {
    const localStore = readLocalCheckpointStore();
    for (const item of Object.values(localStore.checkpoints)) {
      if (item.status === "interrupted" && !seenThreads.has(item.thread_id)) {
        seenThreads.add(item.thread_id);
        const interruptData = item.pending_interrupt?.[0]?.value || item.pending_interrupt || {};
        pausedList.push({
          threadId: item.thread_id,
          missionTitle: interruptData.missionTitle || `Thread ${item.thread_id.slice(0, 10)}`,
          proposedActionsCount: Array.isArray(interruptData.proposedActions)
            ? interruptData.proposedActions.length
            : 0,
          summary: interruptData.summary || "Paused at Human Approval Gate awaiting sign-off.",
          createdAt: item.updated_at,
          status: "interrupted",
          interruptPayload: interruptData,
        });
      }
    }
  } catch (err) {
    console.warn("[durable-checkpointer] Error querying local paused threads:", err);
  }

  return pausedList;
}
