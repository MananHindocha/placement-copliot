import { NextRequest, NextResponse } from "next/server";
import { getScenarioById } from "@/lib/code-comprehension/packs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ scenarioId: string }> }
) {
  try {
    const { scenarioId } = await params;
    const scenario = await getScenarioById(scenarioId);

    if (!scenario) {
      return NextResponse.json(
        { success: false, error: `Scenario '${scenarioId}' not found` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      scenario,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load scenario" },
      { status: 500 }
    );
  }
}
