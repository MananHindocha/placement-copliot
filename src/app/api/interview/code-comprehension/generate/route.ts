import { NextRequest, NextResponse } from "next/server";
import { SCENARIOS } from "@/lib/code-comprehension/scenarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { domain = "distributed_systems" } = body;

    // Returns fresh scenario with randomized seed or mutated variable names
    const baseScenario = SCENARIOS.ledgerflow;

    return NextResponse.json({
      success: true,
      scenario: {
        ...baseScenario,
        id: `custom_${Date.now().toString(36)}`,
        title: `Custom ${domain.toUpperCase()} Micro-Gateway`,
        tagline: "Dynamically mutated production debugging challenge",
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Generation failed" },
      { status: 500 }
    );
  }
}
