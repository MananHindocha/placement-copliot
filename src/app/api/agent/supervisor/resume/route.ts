import { NextRequest } from "next/server";
import { runCareerSupervisor, type SupervisorTraceStep } from "@/lib/agent/career-supervisor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/agent/supervisor/resume
 * Resumes an interrupted LangGraph checkpoint using Command(resume=...)
 * Streams real-time RESUME -> EXEC -> DONE steps via SSE.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const threadId = body.threadId;
    const approvedIds = body.approvedIds || [];
    const rejectedIds = body.rejectedIds || [];
    const userNote = body.userNote || "";
    const userId = body.userId || "guest-demo-user";

    if (!threadId) {
      return new Response(JSON.stringify({ success: false, error: "Missing required threadId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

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
            threadId,
            resumePayload: {
              approvedIds,
              rejectedIds,
              userNote,
            },
            onStepStream: (step: SupervisorTraceStep) => {
              sendEvent("step", step);
            },
          });

          sendEvent("done", supervisorResult);
          controller.close();
        } catch (err: unknown) {
          const errorMessage = err instanceof Error ? err.message : "Error resuming supervisor run";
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
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to resume supervisor checkpoint";
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
