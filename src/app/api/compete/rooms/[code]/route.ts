import { NextRequest, NextResponse } from "next/server";
import {
  getArenaRoom,
  joinArenaRoom,
  updateParticipantStatus,
  startRoomCountdown,
  startRoomMatch,
  submitParticipantSolution,
} from "@/lib/compete/room-store";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const room = await getArenaRoom(code);
    if (!room) {
      return NextResponse.json(
        { success: false, error: `Room "${code}" not found` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      room,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to get room" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const body = await req.json();
    const action = body.action;

    if (!action) {
      return NextResponse.json(
        { success: false, error: "Action is required" },
        { status: 400 }
      );
    }

    let updatedRoom;

    switch (action) {
      case "JOIN": {
        if (!body.user || !body.user.userId) {
          return NextResponse.json({ success: false, error: "User is required" }, { status: 400 });
        }
        updatedRoom = await joinArenaRoom(code, body.user);
        break;
      }

      case "UPDATE_PROGRESS": {
        if (!body.userId || !body.updates) {
          return NextResponse.json({ success: false, error: "userId and updates are required" }, { status: 400 });
        }
        updatedRoom = await updateParticipantStatus(code, body.userId, body.updates);
        break;
      }

      case "START_COUNTDOWN": {
        if (!body.userId) {
          return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
        }
        updatedRoom = await startRoomCountdown(code, body.userId);
        break;
      }

      case "START_MATCH": {
        updatedRoom = await startRoomMatch(code);
        break;
      }

      case "SUBMIT": {
        if (!body.userId) {
          return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
        }
        updatedRoom = await submitParticipantSolution(
          code,
          body.userId,
          body.testsPassed || 0,
          body.totalTests || 1,
          body.score || 0,
          body.codeLength
        );
        break;
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      room: updatedRoom,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process room action" },
      { status: 500 }
    );
  }
}
