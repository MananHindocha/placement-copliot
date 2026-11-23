import { NextRequest, NextResponse } from "next/server";
import { SCENARIO_CATALOG } from "@/lib/code-comprehension/catalog";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role");

    let items = SCENARIO_CATALOG;
    if (role && role !== "all") {
      items = items.filter((s) => s.roleId === role);
    }

    return NextResponse.json({
      success: true,
      total: items.length,
      scenarios: items,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to list scenarios" },
      { status: 500 }
    );
  }
}
