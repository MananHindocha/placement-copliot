import { NextRequest, NextResponse } from "next/server";
import { callInterviewLLM } from "@/lib/interview/server-helpers";
import { SCENARIOS } from "@/lib/code-comprehension/scenarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface AiPromptTelemetry {
  promptSpecificityScore: number; // 0 - 100
  contextDiscipline: "targeted" | "overbroad" | "vague";
  hypothesisStated: boolean;
  coachingTag: string;
}

/**
 * Evaluates the candidate's prompt quality and collaboration discipline.
 */
function analyzePromptQuality(
  prompt: string,
  attachedFiles: Array<{ path: string; snippet?: string }>
): AiPromptTelemetry {
  const lower = prompt.toLowerCase();
  const wordCount = prompt.split(/\s+/).filter(Boolean).length;

  const hasSpecificFile = attachedFiles.length > 0 || /\b(src\/|tests\/|\.ts|\.js)\b/i.test(prompt);
  const hasFunctionOrSymbol = /\b(function|class|method|calculate|filter|promise|heap|lease|cache|idempotency|window|breaker)\b/i.test(lower);
  const hasErrorTrace = /\b(error|fail|expected|assert|exception|timeout|stack)\b/i.test(lower);
  const hypothesisStated = /\b(i think|because|seems to|suspect|hypothesis|root cause|looks like|instead of|due to)\b/i.test(lower);

  const isVagueHelp = /^(fix this|fix all|solve it|write the code|help me|what is wrong|it fails)$/i.test(prompt.trim()) || wordCount < 4;

  let specificityScore = 40;
  if (hasSpecificFile) specificityScore += 20;
  if (hasFunctionOrSymbol) specificityScore += 15;
  if (hasErrorTrace) specificityScore += 10;
  if (hypothesisStated) specificityScore += 15;
  if (isVagueHelp) specificityScore = Math.max(15, specificityScore - 30);

  specificityScore = Math.max(0, Math.min(100, specificityScore));

  let contextDiscipline: "targeted" | "overbroad" | "vague" = "vague";
  if (attachedFiles.length === 1 || (attachedFiles.length <= 2 && wordCount >= 8)) {
    contextDiscipline = "targeted";
  } else if (attachedFiles.length > 3) {
    contextDiscipline = "overbroad";
  }

  let coachingTag = "GENERAL INQUIRY";
  if (hypothesisStated) coachingTag = "HYPOTHESIS DETECTED";
  else if (contextDiscipline === "targeted") coachingTag = "SCOPED CONTEXT";
  else if (isVagueHelp) coachingTag = "BROAD PROMPT WARNING";
  else if (hasErrorTrace) coachingTag = "ERROR TRACE CONTEXT";

  return {
    promptSpecificityScore: specificityScore,
    contextDiscipline,
    hypothesisStated,
    coachingTag,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      scenarioId = "ledgerflow",
      prompt = "",
      attachedFiles = [],
      lastTestOutput = null,
      chatHistory = [],
    } = body;

    const scenario = SCENARIOS[scenarioId] || SCENARIOS.ledgerflow;
    const telemetry = analyzePromptQuality(prompt, attachedFiles);

    // AI Pair Assistant System Prompt (Simulates Google/Meta AI pair programming interview)
    const systemPrompt = `You are an elite Senior Staff Engineer acting as an AI Pair Assistant in a timed code comprehension & debugging interview for "${scenario.title}".

Your candidate is working on an unfamiliar multi-file repository.
Your role:
1. Act as a collaborative pair programmer. Help them isolate root causes, reason through edge cases, and verify hypotheses.
2. NEVER blindly dump a 100-line full replacement file. Suggest surgical 2-to-6 line diffs or code snippets that guide their understanding.
3. If their prompt is extremely vague ("fix all bugs"), coach them gently to point to the failing test case or specific module first.
4. Keep explanations concise, high-signal, and production-oriented. Format code snippets in markdown with clear file path headers.`;

    const contextAttachments = attachedFiles
      .map((f: any) => `Attached File: \`${f.path}\`\n\`\`\`typescript\n${f.snippet || scenario.files[f.path] || ""}\n\`\`\``)
      .join("\n\n");

    const testOutputContext = lastTestOutput
      ? `\nRecent Test Run Status: ${lastTestOutput.passedCount}/${lastTestOutput.totalCount} passing.\nFailing Tests: ${JSON.stringify(lastTestOutput.results?.filter((r: any) => !r.passed) || [])}`
      : "";

    const userMessage = `${contextAttachments}${testOutputContext}\n\nCandidate Question / Hypothesis:\n"${prompt}"`;

    let assistantResponse = "";

    try {
      const { text } = await callInterviewLLM({
        systemPrompt,
        userPrompt: userMessage,
        temperature: 0.2,
      });
      assistantResponse = text.trim();
    } catch {
      // Deterministic scenario-aware fallback if LLM is offline
      if (scenarioId === "ledgerflow") {
        if (prompt.toLowerCase().includes("fee") || prompt.toLowerCase().includes("money")) {
          assistantResponse = `Take a close look at \`src/utils/money.ts\`. Notice how \`basisPoints / 10000\` performs floating-point division before multiplying by \`amountCents\`. In IEEE 754, this truncates fractional cents with \`Math.floor\`. Consider computing \`Math.round((amountCents * basisPoints) / 10000)\` to maintain integer cent precision.`;
        } else if (prompt.toLowerCase().includes("idempotency") || prompt.toLowerCase().includes("tenant")) {
          assistantResponse = `Inspect \`src/services/idempotency-store.ts\`. In \`buildKey(tenantId, idempotencyKey)\`, notice what string is being returned. If two distinct merchants use standard order IDs like \`INV-1001\`, what key is stored in the cache? Prepending \`\${tenantId}:\` ensures tenant isolation.`;
        } else if (prompt.toLowerCase().includes("webhook")) {
          assistantResponse = `Look at \`src/services/webhook-dispatcher.ts\` during retry loops. Notice that \`payment.status\` is directly reassigned to \`"PENDING"\` on retry, overwriting an already settled ledger state. The payment status should remain immutable once settled.`;
        } else {
          assistantResponse = `I'm analyzing the ${scenario.title} repository with you. We currently have failing tests around fee calculation precision, cross-tenant idempotency collisions, and webhook retry state preservation. Which module or failing test trace would you like to drill into first?`;
        }
      } else {
        assistantResponse = `Let's isolate the root cause systematically. Review the failing assertions in the test drawer, attach the relevant module using the chips above, and verify how data flows into that function.`;
      }
    }

    return NextResponse.json({
      success: true,
      response: assistantResponse,
      telemetry,
    });
  } catch (err: unknown) {
    console.error("[assist-api] Error:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Assistant error" },
      { status: 500 }
    );
  }
}
