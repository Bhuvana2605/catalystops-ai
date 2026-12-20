import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  addTaskAttachment,
  addTaskComment,
  deleteTask,
  updateTask,
} from "@/lib/data/repository";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    if (body.action === "add_comment") {
      if (!body.body || typeof body.body !== "string" || !body.body.trim()) {
        return NextResponse.json({ error: "Comment body is required" }, { status: 400 });
      }
      const comment = await addTaskComment(session, id, body.body.trim());
      return NextResponse.json({ comment });
    }

    if (body.action === "add_attachment") {
      if (!body.label || !body.url) {
        return NextResponse.json({ error: "Attachment label and URL are required" }, { status: 400 });
      }
      const attachment = await addTaskAttachment(
        session,
        id,
        String(body.label).trim(),
        String(body.url).trim()
      );
      return NextResponse.json({ attachment });
    }

    const task = await updateTask(session, id, body);
    return NextResponse.json({ task });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update task";
    const status = msg.includes("Permission denied")
      ? 403
      : msg.includes("not found")
      ? 404
      : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  try {
    await deleteTask(session, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete task";
    const status = msg.includes("Permission denied")
      ? 403
      : msg.includes("not found")
      ? 404
      : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
