import { NextRequest, NextResponse } from "next/server";
import { createArenaRoom, type CreateRoomInput } from "@/lib/compete/room-store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateRoomInput;

    if (!body.mode || !body.problemId || !body.hostUser?.userId) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (mode, problemId, hostUser)" },
        { status: 400 }
      );
    }

    const room = await createArenaRoom(body);

    return NextResponse.json({
      success: true,
      room,
    });
  } catch (error: any) {
    console.error("[Create Room API] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create arena room" },
      { status: 500 }
    );
  }
}
