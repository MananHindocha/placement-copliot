import { NextRequest, NextResponse } from "next/server";
import {
  storeEpisode,
  recallEpisodes,
  markEpisodeResolved,
  type MemoryNamespace,
} from "@/lib/agent/episodic-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agent/memory
 * Query recalled episodic memories for a candidate
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "guest-demo-user";
    const query = searchParams.get("query") || "technical interview";
    const nsParam = searchParams.get("namespace");
    const namespaces = nsParam
      ? (nsParam.split(",") as MemoryNamespace[])
      : undefined;
    const topK = parseInt(searchParams.get("topK") || "4", 10);

    const memories = await recallEpisodes(userId, query, namespaces, topK);
    return NextResponse.json({ success: true, memories });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to recall episodic memories";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * POST /api/agent/memory
 * Store a new episode or mark an existing episode resolved
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action || "store";

    if (action === "resolve") {
      const episodeId = body.episodeId;
      if (!episodeId) {
        return NextResponse.json({ success: false, error: "Missing episodeId" }, { status: 400 });
      }
      await markEpisodeResolved(episodeId);
      return NextResponse.json({ success: true, resolvedId: episodeId });
    }

    const { userId, namespace, skillTag, summary, evidence, resolved } = body;
    if (!summary || !namespace) {
      return NextResponse.json(
        { success: false, error: "Missing required summary or namespace" },
        { status: 400 }
      );
    }

    const stored = await storeEpisode({
      userId: userId || "guest-demo-user",
      namespace,
      skillTag,
      summary,
      evidence,
      resolved,
    });

    return NextResponse.json({ success: true, memory: stored });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to store episodic memory";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
