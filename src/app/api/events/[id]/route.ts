import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  deleteEvent,
  getEventById,
  listProjects,
  listTasks,
  updateEvent,
} from "@/lib/data/repository";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const event = await getEventById(session, id);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const [allTasks, allProjects] = await Promise.all([
    listTasks(session),
    listProjects(session),
  ]);
  const linkedTasks = allTasks.filter(
    (t) => t.related_event_id === id || t.related_label === event.title
  );
  const linkedProjects = allProjects.filter((p) => p.related_event_id === id);

  return NextResponse.json({ event, tasks: linkedTasks, projects: linkedProjects });
}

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
    const event = await updateEvent(session, id, body);
    return NextResponse.json({ event });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update event";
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
    await deleteEvent(session, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete event";
    const status =
      msg.includes("cannot be deleted") || msg.includes("Permission denied")
        ? 403
        : msg.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
