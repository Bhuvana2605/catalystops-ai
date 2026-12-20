import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import { createEvent, listEvents } from "@/lib/data/repository";

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(100),
  description: z.string().max(3000).nullable().optional(),
  event_date: z.string().nullable().optional(),
  venue: z.string().max(300).nullable().optional(),
  status: z.enum(["Planned", "In Preparation", "Confirmed", "Completed", "Archived Gallery", "Cancelled"]).optional(),
  associated_collaborators: z.array(z.string()).optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const events = await listEvents(session);
  return NextResponse.json({ events });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid event payload" }, { status: 400 });
  }

  const event = await createEvent(session, {
    ...parsed.data,
    data_classification: "User Provided",
  });
  return NextResponse.json({ event }, { status: 201 });
}
