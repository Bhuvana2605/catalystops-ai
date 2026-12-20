import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import { createTasksBatch, listTasks } from "@/lib/data/repository";
import { TASK_STATUSES } from "@/lib/types";

const singleTaskSchema = z.object({
  title: z.string().trim().min(2).max(250),
  description: z.string().max(4000).nullable().optional(),
  category: z.string().max(100).optional(),
  project_id: z.string().nullable().optional(),
  phase: z.string().max(150).nullable().optional(),
  parent_task_id: z.string().nullable().optional(),
  related_event_id: z.string().nullable().optional(),
  related_partner_id: z.string().nullable().optional(),
  related_label: z.string().max(250).nullable().optional(),
  assigned_team_id: z.string().nullable().optional(),
  assigned_team_name: z.string().max(100).nullable().optional(),
  accountable_owner_id: z.string().nullable().optional(),
  assigned_responsibility: z.string().max(150).nullable().optional(),
  collaborator_ids: z.array(z.string()).optional(),
  collaborator_names: z.array(z.string()).optional(),
  priority: z.enum(["Low", "Medium", "High", "Urgent"]).optional(),
  start_date: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  relative_deadline_guidance: z.string().max(200).nullable().optional(),
  status: z.enum(TASK_STATUSES as [string, ...string[]]).optional(),
  deliverable: z.string().max(500).nullable().optional(),
  deliverable_confirmed: z.boolean().optional(),
  approval_required: z.boolean().optional(),
  is_recurring_weekly: z.boolean().optional(),
  dependency_ids: z.array(z.string()).optional(),
  creation_source: z.string().max(100).optional(),
  data_classification: z.enum(["User Provided", "Simulated", "AI Generated"]).optional(),
});

const batchSchema = z.object({
  tasks: z.array(singleTaskSchema).min(1).max(150),
  actionType: z.string().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tasks = await listTasks(session);
  return NextResponse.json({ tasks });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);

  try {
    if (body && Array.isArray(body.tasks)) {
      const parsed = batchSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid tasks batch" },
          { status: 400 }
        );
      }
      const created = await createTasksBatch(
        session,
        parsed.data.tasks as Array<Parameters<typeof createTasksBatch>[1][number]>,
        parsed.data.actionType || "ai_tasks_approved"
      );
      return NextResponse.json({ tasks: created }, { status: 201 });
    }

    const parsedSingle = singleTaskSchema.safeParse(body);
    if (!parsedSingle.success) {
      return NextResponse.json(
        { error: parsedSingle.error.issues[0]?.message || "Invalid task payload" },
        { status: 400 }
      );
    }

    const created = await createTasksBatch(
      session,
      [parsedSingle.data as Parameters<typeof createTasksBatch>[1][number]],
      "task_created"
    );
    return NextResponse.json({ task: created[0] }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create task";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
