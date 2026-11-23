import { NextRequest, NextResponse } from "next/server";
import { getCompeteProfile, listSquadProfiles } from "@/lib/compete/room-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "current-user";
    const name = searchParams.get("name") || "You";

    const profile = await getCompeteProfile(userId, name);
    const squad = await listSquadProfiles(userId);

    return NextResponse.json({
      success: true,
      profile,
      squad,
    });
  } catch (error: any) {
    console.error("[Compete Profile API] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to retrieve profile" },
      { status: 500 }
    );
  }
}
