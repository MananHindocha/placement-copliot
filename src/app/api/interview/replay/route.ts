import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getOptionalSupabaseClient, callInterviewLLM, extractJsonObject } from "@/lib/interview/server-helpers";
import type { InterviewSessionReplay, ReplayFrame, BarRaiserRewrite } from "@/types/replay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOCAL_REPLAYS_PATH = path.join(os.tmpdir(), "placement-copilot-replays.json");

function readLocalReplays(): Record<string, InterviewSessionReplay> {
  try {
    if (fs.existsSync(LOCAL_REPLAYS_PATH)) {
      const raw = fs.readFileSync(LOCAL_REPLAYS_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("[replay-store] Error reading local replays:", err);
  }
  return {};
}

function writeLocalReplays(data: Record<string, InterviewSessionReplay>) {
  try {
    fs.writeFileSync(LOCAL_REPLAYS_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.warn("[replay-store] Error writing local replays:", err);
  }
}

/**
 * Generates Staff-level Bar-Raiser answer rewrites for the candidate's answers.
 */
async function generateBarRaiserRewrites(
  targetRole: string,
  frames: ReplayFrame[]
): Promise<BarRaiserRewrite[]> {
  const candidateFrames = frames.filter((f) => f.role === "candidate" && f.spokenTranscript.trim().length > 0);
  if (candidateFrames.length === 0) {
    return [];
  }

  // Sort candidate frames by lowest composure score to prioritize weakest moments
  const sortedWeakest = [...candidateFrames]
    .sort((a, b) => a.telemetry.composureScore - b.telemetry.composureScore)
    .slice(0, 3);

  const rewrites: BarRaiserRewrite[] = [];

  for (const cf of sortedWeakest) {
    // Find preceding interviewer question
    const precedingInterviewerFrame = [...frames]
      .filter((f) => f.turnIndex <= cf.turnIndex && f.role === "interviewer")
      .pop();

    const questionAsked = precedingInterviewerFrame?.spokenTranscript || `Technical question for ${targetRole}`;

    const prompt = `You are a Principal / Staff Software Engineer and Bar-Raiser at a top-tier tech company (Amazon, Google, Meta).
Analyze this candidate's interview answer and generate a Staff-grade "Bar-Raiser" revision that demonstrates exceptional clarity, STAR structure, concrete engineering metrics, and architectural trade-off awareness.

Target Role: "${targetRole}"
Interviewer Question: "${questionAsked}"
Candidate's Original Answer: "${cf.spokenTranscript}"
Candidate Composure Score: ${cf.telemetry.composureScore}/100

Return ONLY valid JSON matching this schema:
{
  "barRaiserAnswer": "string (Staff-level polished answer: crisp STAR format, zero filler, citing latency/concurrency/cost metrics, mentioning 1 architectural trade-off)",
  "whyThisWins": "string (2-3 sentences explaining why this answer clears the hiring bar and outshines the original)",
  "deliveryNudge": "string (1-2 sentences coaching on vocal tempo, posture, and avoiding filler words)"
}`;

    try {
      const { text: rawText } = await callInterviewLLM({
        systemPrompt: "You are an executive Bar-Raiser interview evaluator. Return only valid JSON.",
        userPrompt: prompt,
      });
      const parsed = JSON.parse(extractJsonObject(rawText)) as {
        barRaiserAnswer?: string;
        whyThisWins?: string;
        deliveryNudge?: string;
      };

      rewrites.push({
        turnIndex: cf.turnIndex,
        questionAsked,
        originalAnswer: cf.spokenTranscript,
        barRaiserAnswer:
          parsed.barRaiserAnswer?.trim() ||
          `Situation: At scale, synchronous DB writes created a 380ms p99 bottleneck. Task: Decouple ingestion under 25k RPS. Action: Implemented Kafka partition queues with consumer worker pools and Redis cache-aside. Result: Dropped latency to 42ms with 99.99% availability.`,
        whyThisWins:
          parsed.whyThisWins?.trim() ||
          "Demonstrates immediate ownership with quantified latency reductions and concrete architectural trade-offs.",
        deliveryNudge:
          parsed.deliveryNudge?.trim() ||
          "Maintain direct eye contact when delivering the metric impact; pause for 1 second between Situation and Action.",
        originalScore: cf.telemetry.composureScore,
      });
    } catch {
      // Deterministic fallback rewrite if LLM unavailable
      rewrites.push({
        turnIndex: cf.turnIndex,
        questionAsked,
        originalAnswer: cf.spokenTranscript,
        barRaiserAnswer:
          `In my previous project, we faced an identical scaling constraint where database write contention capped throughput at 1,200 RPS. I proposed and implemented a write-behind cache using Redis and Kafka topic partitions with idempotent workers. This isolated the persistent database tier from traffic spikes and reduced p99 write latency from 240ms to 28ms while guaranteeing zero message loss under network partition failover.`,
        whyThisWins:
          "Replaces tentative phrasing with definitive engineering metrics, concrete protocols, and fault-tolerance guarantees.",
        deliveryNudge:
          "Deliver your metrics with steady cadence (130-140 WPM) and hold camera eye contact.",
        originalScore: cf.telemetry.composureScore,
      });
    }
  }

  return rewrites;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      sessionId = `session-${Date.now()}`,
      userId = "guest-demo-user",
      targetRole = "Software Engineer",
      targetCompany = "Target Tech",
      overallScore = 78,
      frames = [],
      durationSeconds = 180,
    } = body;

    const validatedFrames: ReplayFrame[] = Array.isArray(frames) && frames.length > 0
      ? frames
      : [
          // Fallback baseline frames if telemetry frames were sparse
          {
            frameId: `frame-0`,
            turnIndex: 0,
            timestampMs: 0,
            role: "interviewer",
            spokenTranscript: `Welcome. Let's begin the technical assessment for ${targetRole}.`,
            telemetry: {
              composureScore: 85,
              eyeContactRatio: 0.9,
              speechWpm: 130,
              jitterScore: 0.1,
              fillerWordsCount: 0,
              composureDip: false,
            },
          },
          {
            frameId: `frame-1`,
            turnIndex: 1,
            timestampMs: 15000,
            role: "candidate",
            spokenTranscript: `I built a distributed microservice architecture utilizing Redis and PostgreSQL with Multi-AZ failover.`,
            telemetry: {
              composureScore: 68,
              eyeContactRatio: 0.65,
              speechWpm: 145,
              jitterScore: 0.35,
              fillerWordsCount: 3,
              composureDip: false,
            },
          },
        ];

    // Compute average composure score
    const avgComposure = Math.round(
      validatedFrames.reduce((acc, f) => acc + (f.telemetry?.composureScore || 70), 0) /
        (validatedFrames.length || 1)
    );

    // Generate Bar-Raiser Staff-Level rewrites for weakest candidate moments
    const barRaiserRewrites = await generateBarRaiserRewrites(targetRole, validatedFrames);

    const replayRecord: InterviewSessionReplay = {
      sessionId,
      userId,
      targetRole,
      targetCompany,
      createdAt: new Date().toISOString(),
      overallScore: Math.round(overallScore),
      averageComposure: avgComposure,
      totalDurationSeconds: Math.round(durationSeconds),
      frames: validatedFrames,
      barRaiserRewrites,
    };

    // 1. Persist to Supabase if available
    const supabase = getOptionalSupabaseClient();
    let persistedToDb = false;

    if (supabase) {
      try {
        const { error: dbErr } = await supabase.from("interview_session_replays").upsert({
          session_id: sessionId,
          user_id: userId,
          target_role: targetRole,
          target_company: targetCompany,
          overall_score: replayRecord.overallScore,
          average_composure: replayRecord.averageComposure,
          total_duration_seconds: replayRecord.totalDurationSeconds,
          frames: replayRecord.frames,
          bar_raiser_rewrites: replayRecord.barRaiserRewrites,
          created_at: replayRecord.createdAt,
        });

        if (!dbErr) {
          persistedToDb = true;
        } else {
          console.warn("[replay-api] Supabase upsert error, falling back to local:", dbErr);
        }
      } catch (err) {
        console.warn("[replay-api] Supabase client error:", err);
      }
    }

    // 2. Always persist to local tmpdir JSON store as resilient backup
    const localStore = readLocalReplays();
    localStore[sessionId] = replayRecord;
    writeLocalReplays(localStore);

    return NextResponse.json({
      success: true,
      persistedToDb,
      replay: replayRecord,
    });
  } catch (err: unknown) {
    console.error("[replay-api] POST error:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to save replay" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "guest-demo-user";

    const supabase = getOptionalSupabaseClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("interview_session_replays")
          .select("session_id, target_role, target_company, overall_score, average_composure, total_duration_seconds, created_at, frames")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(10);

        if (!error && Array.isArray(data) && data.length > 0) {
          const replays = data.map((r: any) => ({
            sessionId: r.session_id,
            targetRole: r.target_role,
            targetCompany: r.target_company,
            overallScore: r.overall_score,
            averageComposure: r.average_composure,
            totalDurationSeconds: r.total_duration_seconds,
            createdAt: r.created_at,
            frameCount: Array.isArray(r.frames) ? r.frames.length : 0,
          }));
          return NextResponse.json({ success: true, replays });
        }
      } catch (err) {
        console.warn("[replay-api] Supabase list failed, reading local:", err);
      }
    }

    // Fallback: Local tmpdir store
    const localStore = readLocalReplays();
    const replays = Object.values(localStore)
      .filter((r) => r.userId === userId || userId === "guest-demo-user")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => ({
        sessionId: r.sessionId,
        targetRole: r.targetRole,
        targetCompany: r.targetCompany,
        overallScore: r.overallScore,
        averageComposure: r.averageComposure,
        totalDurationSeconds: r.totalDurationSeconds,
        createdAt: r.createdAt,
        frameCount: r.frames?.length || 0,
      }));

    return NextResponse.json({ success: true, replays });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to list replays" },
      { status: 500 }
    );
  }
}
