import { NextRequest, NextResponse } from "next/server";
import {
  getStudyTasks,
  addStudyTasks,
  updateStudyTask,
  deleteStudyTask,
  getStudyPlanStats,
} from "@/lib/services/study-plan.service";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "current-student-user";

    const tasks = await getStudyTasks(userId);
    const stats = await getStudyPlanStats(userId);

    return NextResponse.json({
      success: true,
      tasks,
      stats,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load study plan tasks" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = body.userId || "current-student-user";
    const tasks = Array.isArray(body.tasks) ? body.tasks : [body.task];

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({ success: false, error: "No tasks provided" }, { status: 400 });
    }

    const result = await addStudyTasks(userId, tasks);

    return NextResponse.json({
      success: true,
      addedCount: result.added.length,
      addedTasks: result.added,
      totalCount: result.total,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to add study tasks" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = body.userId || "current-student-user";
    const { taskId, updates } = body;

    if (!taskId || !updates) {
      return NextResponse.json({ success: false, error: "taskId and updates are required" }, { status: 400 });
    }

    const updated = await updateStudyTask(userId, taskId, updates);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    const stats = await getStudyPlanStats(userId);

    return NextResponse.json({
      success: true,
      task: updated,
      stats,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update study task" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "current-student-user";
    const taskId = searchParams.get("taskId");

    if (!taskId) {
      return NextResponse.json({ success: false, error: "taskId is required" }, { status: 400 });
    }

    const deleted = await deleteStudyTask(userId, taskId);
    const stats = await getStudyPlanStats(userId);

    return NextResponse.json({
      success: true,
      deleted,
      stats,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete task" },
      { status: 500 }
    );
  }
}
