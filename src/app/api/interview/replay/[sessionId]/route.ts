import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getOptionalSupabaseClient } from "@/lib/interview/server-helpers";
import type { InterviewSessionReplay } from "@/types/replay";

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
    console.warn("[replay-api] Error reading local replays:", err);
  }
  return {};
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const { sessionId } = await context.params;

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: "Session ID parameter missing" },
        { status: 400 }
      );
    }

    const supabase = getOptionalSupabaseClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("interview_session_replays")
          .select("*")
          .eq("session_id", sessionId)
          .maybeSingle();

        if (!error && data) {
          const replay: InterviewSessionReplay = {
            sessionId: data.session_id,
            userId: data.user_id,
            targetRole: data.target_role,
            targetCompany: data.target_company,
            createdAt: data.created_at,
            overallScore: data.overall_score,
            averageComposure: data.average_composure,
            totalDurationSeconds: data.total_duration_seconds,
            frames: data.frames || [],
            barRaiserRewrites: data.bar_raiser_rewrites || [],
          };
          return NextResponse.json({ success: true, replay, source: "supabase" });
        }
      } catch (err) {
        console.warn("[replay-api] Supabase get error, falling back to local:", err);
      }
    }

    // Fallback: local tmpdir store
    const localStore = readLocalReplays();
    const localReplay = localStore[sessionId];

    if (localReplay) {
      return NextResponse.json({ success: true, replay: localReplay, source: "local_tmpdir" });
    }

    // If not found, return synthetic demonstration replay so the user is never left with a blank or broken screen
    const syntheticReplay: InterviewSessionReplay = {
      sessionId,
      userId: "guest-demo-user",
      targetRole: "Senior Distributed Systems Engineer",
      targetCompany: "Amazon AWS",
      createdAt: new Date().toISOString(),
      overallScore: 82,
      averageComposure: 76,
      totalDurationSeconds: 240,
      frames: [
        {
          frameId: "demo-f0",
          turnIndex: 0,
          timestampMs: 0,
          role: "interviewer",
          spokenTranscript:
            "Tell me about a time you designed a high-throughput distributed system and resolved an unexpected Single Point of Failure under peak traffic.",
          televiewerTimestamp: "00:00",
          telemetry: {
            composureScore: 88,
            eyeContactRatio: 0.94,
            speechWpm: 128,
            jitterScore: 0.12,
            fillerWordsCount: 0,
            composureDip: false,
          },
        },
        {
          frameId: "demo-f1",
          turnIndex: 1,
          timestampMs: 45000,
          role: "candidate",
          spokenTranscript:
            "Um, so we had like an e-commerce checkout service and the database kind of slowed down when everyone was buying. So we just increased the database instance size.",
          televiewerTimestamp: "00:45",
          telemetry: {
            composureScore: 48,
            eyeContactRatio: 0.42,
            speechWpm: 165,
            jitterScore: 0.78,
            fillerWordsCount: 5,
            composureDip: true,
          },
          isComposureDip: true,
        },
        {
          frameId: "demo-f2",
          turnIndex: 2,
          timestampMs: 110000,
          role: "interviewer",
          spokenTranscript:
            "Vertical scaling works temporarily, but how did you architect for high availability and failover if that primary database node had an unrecoverable hardware failure?",
          televiewerTimestamp: "01:50",
          telemetry: {
            composureScore: 85,
            eyeContactRatio: 0.91,
            speechWpm: 132,
            jitterScore: 0.15,
            fillerWordsCount: 0,
            composureDip: false,
          },
        },
        {
          frameId: "demo-f3",
          turnIndex: 3,
          timestampMs: 175000,
          role: "candidate",
          spokenTranscript:
            "Right, we introduced an Active-Passive Multi-AZ standby replica with automatic DNS failover via AWS Route 53 and buffered all asynchronous order events using Kafka topics with idempotent consumer workers.",
          televiewerTimestamp: "02:55",
          telemetry: {
            composureScore: 84,
            eyeContactRatio: 0.88,
            speechWpm: 138,
            jitterScore: 0.22,
            fillerWordsCount: 1,
            composureDip: false,
          },
        },
      ] as any,
      barRaiserRewrites: [
        {
          turnIndex: 1,
          questionAsked:
            "Tell me about a time you designed a high-throughput distributed system and resolved an unexpected Single Point of Failure under peak traffic.",
          originalAnswer:
            "Um, so we had like an e-commerce checkout service and the database kind of slowed down when everyone was buying. So we just increased the database instance size.",
          barRaiserAnswer:
            "During Black Friday peak traffic at 18,000 RPS, our monolithic PostgreSQL primary reached 96% connection pool saturation. Rather than vertically scaling, I architected an asynchronous write-behind buffer using Amazon SQS and Redis Cache-Aside for product catalog reads. This dropped p99 query latency from 480ms to 28ms and prevented database crashes during a 3x traffic surge.",
          whyThisWins:
            "Staff engineers solve structural bottlenecks with architectural decoupling rather than expensive vertical compute bumps. Cites precise RPS, p99 metrics, and concrete patterns.",
          deliveryNudge:
            "Maintain steady eye contact with the camera lens and eliminate tentative fillers ('um, like') during the first 10 seconds of your answer.",
          originalScore: 48,
        },
      ],
    };

    return NextResponse.json({ success: true, replay: syntheticReplay, source: "demo_synthetic" });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to load replay" },
      { status: 500 }
    );
  }
}
