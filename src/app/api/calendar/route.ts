import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  createCustomCalendarEntry,
  deleteCustomCalendarEntry,
  getUnifiedCalendarData,
  updateCustomCalendarEntry,
} from "@/lib/data/repository";

const createEntrySchema = z.object({
  title: z.string().trim().min(2).max(200),
  entry_type: z.enum([
    "Internal Meeting",
    "Project Milestone",
    "Registration Window",
    "Custom",
  ]),
  start_at: z.string().min(8),
  end_at: z.string().nullable().optional(),
  all_day: z.boolean().optional(),
  related_event_id: z.string().nullable().optional(),
  related_project_id: z.string().nullable().optional(),
  assigned_member_name: z.string().max(150).nullable().optional(),
  location_or_link: z.string().max(300).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const data = await getUnifiedCalendarData(session);
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid calendar entry" },
      { status: 400 }
    );
  }

  const entry = await createCustomCalendarEntry(session, {
    title: parsed.data.title,
    entry_type: parsed.data.entry_type,
    start_at: parsed.data.start_at,
    end_at: parsed.data.end_at ?? null,
    all_day: Boolean(parsed.data.all_day),
    related_event_id: parsed.data.related_event_id ?? null,
    related_project_id: parsed.data.related_project_id ?? null,
    assigned_member_name: parsed.data.assigned_member_name ?? null,
    location_or_link: parsed.data.location_or_link ?? null,
    description: parsed.data.description ?? null,
  });
  return NextResponse.json({ entry }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || !body.id) {
    return NextResponse.json({ error: "Entry id is required" }, { status: 400 });
  }
  const entry = await updateCustomCalendarEntry(session, String(body.id), body);
  return NextResponse.json({ entry });
}

export async function DELETE(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  try {
    await deleteCustomCalendarEntry(session, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
