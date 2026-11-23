import { NextRequest, NextResponse } from "next/server";
import { runCareerSupervisor, type SupervisorTraceStep } from "@/lib/agent/career-supervisor";
import { listPausedThreads } from "@/lib/agent/durable-checkpointer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agent/supervisor
 * Retrieves all multi-day missions currently paused at a LangGraph interrupt() gate
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || undefined;
    const pausedThreads = await listPausedThreads(userId);
    return NextResponse.json({ success: true, pausedThreads });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to list paused threads";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * POST /api/agent/supervisor
 * Server-Sent Events (SSE) endpoint streaming real-time execution steps of the Career Supervisor.
 * Supports both fresh missions (which pause at humanApprovalGateNode) and resuming paused checkpoints via Command(resume=...).
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const goalPrompt = body.goalPrompt || "Prepare for technical interviews";
    const userId = body.userId || "guest-demo-user";
    const targetCompany = body.targetCompany;
    const targetRole = body.targetRole;
    const timeframeDays = body.timeframeDays;
    const threadId = body.threadId;
    const resumePayload = body.resumePayload;

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        try {
          const supervisorResult = await runCareerSupervisor({
            userId,
            goalPrompt,
            targetCompany,
            targetRole,
            timeframeDays,
            threadId,
            resumePayload,
            onStepStream: (step: SupervisorTraceStep) => {
              sendEvent("step", step);
            },
          });

          if (supervisorResult.status === "interrupted") {
            sendEvent("paused", {
              threadId: supervisorResult.threadId,
              interruptPayload: supervisorResult.interruptPayload,
              traceSteps: supervisorResult.traceSteps,
              queuedApprovals: supervisorResult.queuedApprovals,
              summary: supervisorResult.summary,
            });
          } else {
            sendEvent("done", supervisorResult);
          }
          controller.close();
        } catch (err: unknown) {
          const errorMessage = err instanceof Error ? err.message : "Supervisor run encountered an error";
          sendEvent("error", { error: errorMessage });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to initialize supervisor stream";
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
