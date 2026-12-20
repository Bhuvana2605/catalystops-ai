import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import { createProject, listProjects } from "@/lib/data/repository";

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().max(2000).nullable().optional(),
  related_event_id: z.string().nullable().optional(),
  related_event_title: z.string().nullable().optional(),
  event_type: z.string().max(100).nullable().optional(),
  event_format: z.enum(["Offline", "Online", "Hybrid"]).nullable().optional(),
  lead_member_id: z.string().nullable().optional(),
  lead_name: z.string().max(150).nullable().optional(),
  team_member_ids: z.array(z.string()).optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  status: z.enum(["Planning", "Active", "On Hold", "Completed", "Archived"]).optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const projects = await listProjects(session);
  return NextResponse.json({ projects });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid project payload" },
      { status: 400 }
    );
  }

  try {
    const project = await createProject(session, parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create project";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
