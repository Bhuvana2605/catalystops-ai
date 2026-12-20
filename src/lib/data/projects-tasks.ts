import type { WorkspaceSession } from "@/lib/auth/session";
import {
  assertRole,
  getActiveWorkspaceContext,
  getOrCreateDemoStore,
  logActivity,
  pushNotification,
} from "@/lib/data/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  DataClassification,
  ProjectRecord,
  TaskAttachmentRecord,
  TaskCommentRecord,
  TaskRecord,
} from "@/lib/types";
import { calculateProjectProgress } from "@/lib/utils";

export async function listProjects(
  session: WorkspaceSession
): Promise<ProjectRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as ProjectRecord[];
  }
  return [...getOrCreateDemoStore(session).projects];
}

export async function createProject(
  session: WorkspaceSession,
  input: Partial<ProjectRecord> & { name: string }
): Promise<ProjectRecord> {
  const { workspace, role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin", "Project Lead"], "create projects");

  const classification: DataClassification =
    input.data_classification && input.data_classification !== "Public Verified"
      ? input.data_classification
      : session.isDemoUser
      ? "Simulated"
      : "User Provided";

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("projects")
      .insert({
        workspace_id: workspace.id,
        user_id: session.userId,
        name: input.name,
        description: input.description ?? null,
        related_event_id: input.related_event_id ?? null,
        event_type: input.event_type ?? null,
        event_format: input.event_format ?? null,
        lead_member_id: input.lead_member_id ?? null,
        lead_name: input.lead_name ?? null,
        team_member_ids: input.team_member_ids ?? [],
        start_date: input.start_date ?? null,
        end_date: input.end_date ?? null,
        registration_open_at: input.registration_open_at ?? null,
        registration_close_at: input.registration_close_at ?? null,
        submission_deadline_at: input.submission_deadline_at ?? null,
        status: input.status ?? "Planning",
        progress: 0,
        applied_template_ids: input.applied_template_ids ?? [],
        approval_tracker: input.approval_tracker ?? [],
        data_classification: classification,
        created_by: session.userId,
      })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(session, {
      action_type: "project_created",
      entity_type: "project",
      entity_id: data.id,
      entity_title: data.name,
      data_classification: classification,
    });
    return data as ProjectRecord;
  }

  const store = getOrCreateDemoStore(session);
  const now = new Date().toISOString();
  const created: ProjectRecord = {
    id: crypto.randomUUID(),
    workspace_id: workspace.id,
    name: input.name,
    description: input.description ?? null,
    related_event_id: input.related_event_id ?? null,
    related_event_title: input.related_event_title ?? null,
    event_type: input.event_type ?? null,
    event_format: input.event_format ?? null,
    lead_member_id: input.lead_member_id ?? null,
    lead_name: input.lead_name ?? null,
    team_member_ids: input.team_member_ids ?? [],
    start_date: input.start_date ?? null,
    end_date: input.end_date ?? null,
    registration_open_at: input.registration_open_at ?? null,
    registration_close_at: input.registration_close_at ?? null,
    submission_deadline_at: input.submission_deadline_at ?? null,
    status: input.status ?? "Planning",
    progress: 0,
    applied_template_ids: input.applied_template_ids ?? [],
    approval_tracker: input.approval_tracker ?? [],
    data_classification: classification,
    created_by: session.userId,
    created_at: now,
    updated_at: now,
  };
  store.projects.unshift(created);
  await logActivity(session, {
    action_type: "project_created",
    entity_type: "project",
    entity_id: created.id,
    entity_title: created.name,
    data_classification: classification,
  });
  return created;
}

export async function updateProject(
  session: WorkspaceSession,
  id: string,
  patch: Partial<ProjectRecord>
): Promise<ProjectRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin", "Project Lead"], "update projects");

  const projects = await listProjects(session);
  const existing = projects.find((p) => p.id === id);
  if (!existing) throw new Error("Project not found.");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("projects")
      .update({
        name: patch.name ?? existing.name,
        description:
          patch.description !== undefined ? patch.description : existing.description,
        related_event_id:
          patch.related_event_id !== undefined
            ? patch.related_event_id
            : existing.related_event_id,
        lead_member_id:
          patch.lead_member_id !== undefined
            ? patch.lead_member_id
            : existing.lead_member_id,
        lead_name: patch.lead_name !== undefined ? patch.lead_name : existing.lead_name,
        team_member_ids: patch.team_member_ids ?? existing.team_member_ids,
        start_date: patch.start_date !== undefined ? patch.start_date : existing.start_date,
        end_date: patch.end_date !== undefined ? patch.end_date : existing.end_date,
        status: patch.status ?? existing.status,
        progress: patch.progress ?? existing.progress,
        applied_template_ids:
          patch.applied_template_ids ?? existing.applied_template_ids,
        approval_tracker: patch.approval_tracker ?? existing.approval_tracker,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return data as ProjectRecord;
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error("Project not found.");
  store.projects[idx] = {
    ...store.projects[idx],
    ...patch,
    id,
    updated_at: new Date().toISOString(),
  };
  return store.projects[idx];
}

export async function deleteProject(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin", "Project Lead"], "delete projects");

  const projects = await listProjects(session);
  const existing = projects.find((p) => p.id === id);
  if (!existing) throw new Error("Project not found.");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) throw error;
  } else {
    const store = getOrCreateDemoStore(session);
    store.projects = store.projects.filter((p) => p.id !== id);
    store.tasks = store.tasks.map((t) =>
      t.project_id === id ? { ...t, project_id: null, project_name: null } : t
    );
  }

  await logActivity(session, {
    action_type: "project_deleted",
    entity_type: "project",
    entity_id: id,
    entity_title: existing.name,
    data_classification: existing.data_classification,
  });
}

export async function syncProjectProgress(
  session: WorkspaceSession,
  projectId: string | null | undefined
): Promise<number | null> {
  if (!projectId) return null;
  const tasks = await listTasks(session);
  const projectTasks = tasks.filter((t) => t.project_id === projectId);
  const progress = calculateProjectProgress(projectTasks);

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase.from("projects").update({ progress }).eq("id", projectId);
  } else {
    const store = getOrCreateDemoStore(session);
    const idx = store.projects.findIndex((p) => p.id === projectId);
    if (idx !== -1) {
      store.projects[idx].progress = progress;
      store.projects[idx].updated_at = new Date().toISOString();
    }
  }
  return progress;
}

export async function listTasks(session: WorkspaceSession): Promise<TaskRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .or(`workspace_id.eq.${workspace.id},user_id.eq.${session.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const taskIds = rows.map((r) => r.id as string);
    const [depsRes, commentsRes, attachmentsRes] = taskIds.length
      ? await Promise.all([
          supabase.from("task_dependencies").select("*").in("task_id", taskIds),
          supabase.from("task_comments").select("*").in("task_id", taskIds).order("created_at", { ascending: true }),
          supabase.from("task_attachments").select("*").in("task_id", taskIds),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

    const depsMap = new Map<string, string[]>();
    for (const d of (depsRes.data ?? []) as Array<{ task_id: string; depends_on_task_id: string }>) {
      depsMap.set(d.task_id, [...(depsMap.get(d.task_id) ?? []), d.depends_on_task_id]);
    }
    const commentsMap = new Map<string, TaskCommentRecord[]>();
    for (const c of (commentsRes.data ?? []) as TaskCommentRecord[]) {
      commentsMap.set(c.task_id, [...(commentsMap.get(c.task_id) ?? []), c]);
    }
    const attachmentsMap = new Map<string, TaskAttachmentRecord[]>();
    for (const a of (attachmentsRes.data ?? []) as TaskAttachmentRecord[]) {
      attachmentsMap.set(a.task_id, [...(attachmentsMap.get(a.task_id) ?? []), a]);
    }

    return rows.map((r) => ({
      ...(r as unknown as TaskRecord),
      collaborator_ids: Array.isArray(r.collaborator_ids) ? (r.collaborator_ids as string[]) : [],
      collaborator_names: Array.isArray(r.collaborator_names) ? (r.collaborator_names as string[]) : [],
      dependency_ids: depsMap.get(r.id as string) ?? [],
      comments: commentsMap.get(r.id as string) ?? [],
      attachments: attachmentsMap.get(r.id as string) ?? [],
    }));
  }

  return [...getOrCreateDemoStore(session).tasks];
}

export async function createTasksBatch(
  session: WorkspaceSession,
  items: Array<Partial<TaskRecord> & { title: string }>,
  activityActionType = "task_created"
): Promise<TaskRecord[]> {
  if (items.length === 0) return [];
  const { workspace, role } = await getActiveWorkspaceContext(session);
  const now = new Date().toISOString();

  // Only Admin or Project Lead can assign tasks to other members
  const hasAssignment = items.some(
    (i) => Boolean(i.accountable_owner_id || i.assigned_responsibility)
  );
  if (hasAssignment && role === "Team Member") {
    const allowedSelf = items.every(
      (i) =>
        !i.assigned_responsibility ||
        i.assigned_responsibility === session.fullName
    );
    if (!allowedSelf) {
      throw new Error(
        "Permission denied: Only Admins or Project Leads can assign tasks to other workspace members."
      );
    }
  }

  const defaultClass: DataClassification = session.isDemoUser
    ? "Simulated"
    : "User Provided";

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const payload = items.map((item) => ({
      user_id: session.userId,
      workspace_id: workspace.id,
      project_id: item.project_id ?? null,
      phase: item.phase ?? null,
      parent_task_id: item.parent_task_id ?? null,
      title: item.title,
      description: item.description ?? null,
      category: item.category ?? "General Operations",
      related_event_id: item.related_event_id ?? null,
      related_partner_id: item.related_partner_id ?? null,
      related_label: item.related_label ?? null,
      assigned_team_id: item.assigned_team_id ?? null,
      assigned_team_name: item.assigned_team_name ?? null,
      accountable_owner_id: item.accountable_owner_id ?? null,
      assigned_responsibility: item.assigned_responsibility ?? null,
      collaborator_ids: item.collaborator_ids ?? [],
      collaborator_names: item.collaborator_names ?? [],
      priority: item.priority ?? "Medium",
      start_date: item.start_date || null,
      due_date: item.due_date || null,
      relative_deadline_guidance: item.relative_deadline_guidance ?? null,
      status: item.status ?? "Not Started",
      deliverable: item.deliverable ?? null,
      deliverable_confirmed: Boolean(item.deliverable_confirmed),
      approval_required: Boolean(item.approval_required),
      is_recurring_weekly: Boolean(item.is_recurring_weekly),
      creation_source: item.creation_source ?? "Manual",
      created_by: session.userId,
      completion_date: item.status === "Completed" ? now : null,
      data_classification:
        item.data_classification && item.data_classification !== "Public Verified"
          ? item.data_classification
          : defaultClass,
    }));

    const { data, error } = await supabase.from("tasks").insert(payload).select("*");
    if (error) throw error;
    const created = (data ?? []) as TaskRecord[];

    const depRows: Array<{ task_id: string; depends_on_task_id: string }> = [];
    created.forEach((row, idx) => {
      for (const depId of items[idx]?.dependency_ids ?? []) {
        if (depId && depId !== row.id) {
          depRows.push({ task_id: row.id, depends_on_task_id: depId });
        }
      }
    });
    if (depRows.length > 0) {
      await supabase.from("task_dependencies").insert(depRows);
    }

    const projectIds = new Set(created.map((t) => t.project_id).filter(Boolean));
    for (const pid of projectIds) {
      await syncProjectProgress(session, pid);
    }

    await logActivity(session, {
      action_type: activityActionType,
      entity_type: "task",
      entity_id: created.length === 1 ? created[0].id : null,
      entity_title:
        created.length === 1
          ? created[0].title
          : `Created ${created.length} tasks`,
      data_classification: created[0]?.data_classification ?? defaultClass,
    });
    return created.map((c, idx) => ({
      ...c,
      dependency_ids: items[idx]?.dependency_ids ?? [],
      comments: [],
      attachments: [],
    }));
  }

  const store = getOrCreateDemoStore(session);
  const created: TaskRecord[] = items.map((item) => ({
    id: crypto.randomUUID(),
    user_id: session.userId,
    workspace_id: workspace.id,
    project_id: item.project_id ?? null,
    project_name:
      item.project_name ??
      store.projects.find((p) => p.id === item.project_id)?.name ??
      null,
    phase: item.phase ?? null,
    parent_task_id: item.parent_task_id ?? null,
    title: item.title,
    description: item.description ?? null,
    category: item.category ?? "General Operations",
    related_event_id: item.related_event_id ?? null,
    related_partner_id: item.related_partner_id ?? null,
    related_label: item.related_label ?? null,
    assigned_team_id: item.assigned_team_id ?? null,
    assigned_team_name: item.assigned_team_name ?? null,
    accountable_owner_id: item.accountable_owner_id ?? null,
    assigned_responsibility: item.assigned_responsibility ?? null,
    collaborator_ids: item.collaborator_ids ?? [],
    collaborator_names: item.collaborator_names ?? [],
    priority: item.priority ?? "Medium",
    start_date: item.start_date || null,
    due_date: item.due_date || null,
    relative_deadline_guidance: item.relative_deadline_guidance ?? null,
    status: item.status ?? "Not Started",
    deliverable: item.deliverable ?? null,
    deliverable_confirmed: Boolean(item.deliverable_confirmed),
    approval_required: Boolean(item.approval_required),
    approved_by: null,
    approved_at: null,
    is_recurring_weekly: Boolean(item.is_recurring_weekly),
    dependency_ids: item.dependency_ids ?? [],
    comments: [],
    attachments: [],
    creation_source: item.creation_source ?? "Manual",
    created_by: session.userId,
    completion_date: item.status === "Completed" ? now : null,
    data_classification:
      item.data_classification && item.data_classification !== "Public Verified"
        ? item.data_classification
        : defaultClass,
    created_at: now,
    updated_at: now,
  }));

  store.tasks = [...created, ...store.tasks];

  const projectIds = new Set(created.map((t) => t.project_id).filter(Boolean));
  for (const pid of projectIds) {
    await syncProjectProgress(session, pid);
  }

  for (const t of created) {
    if (t.assigned_responsibility) {
      await pushNotification(session, {
        kind: "task_assigned",
        title: "Task assigned",
        message: `${t.title} assigned to ${t.assigned_responsibility}.`,
        link_href: "/tasks",
        recipientName: t.assigned_responsibility,
      });
    }
  }

  await logActivity(session, {
    action_type: activityActionType,
    entity_type: "task",
    entity_id: created.length === 1 ? created[0].id : null,
    entity_title:
      created.length === 1
        ? created[0].title
        : `Created ${created.length} tasks`,
    data_classification: created[0]?.data_classification ?? defaultClass,
  });
  return created;
}

export async function updateTask(
  session: WorkspaceSession,
  id: string,
  patch: Partial<TaskRecord>
): Promise<TaskRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  const tasks = await listTasks(session);
  const existing = tasks.find((t) => t.id === id);
  if (!existing) throw new Error("Task not found.");

  // Enforce task assignment permission
  if (
    (patch.accountable_owner_id !== undefined &&
      patch.accountable_owner_id !== existing.accountable_owner_id) ||
    (patch.assigned_responsibility !== undefined &&
      patch.assigned_responsibility !== existing.assigned_responsibility)
  ) {
    assertRole(role, ["Admin", "Project Lead"], "reassign task owners");
  }

  const nextStatus = patch.status ?? existing.status;
  const nextDeliverable =
    patch.deliverable !== undefined ? patch.deliverable : existing.deliverable;
  const nextDeliverableConfirmed =
    patch.deliverable_confirmed !== undefined
      ? patch.deliverable_confirmed
      : existing.deliverable_confirmed;
  const nextApprovalRequired =
    patch.approval_required !== undefined
      ? patch.approval_required
      : existing.approval_required;
  const nextApprovedBy =
    patch.approved_by !== undefined ? patch.approved_by : existing.approved_by;
  const nextDeps =
    patch.dependency_ids !== undefined ? patch.dependency_ids : existing.dependency_ids;

  // Completion guardrails: prevent false completion without deliverable confirmation, approval, or dependencies
  if (nextStatus === "Completed") {
    if (nextDeps.length > 0) {
      const unfinishedDeps = nextDeps
        .map((depId) => tasks.find((t) => t.id === depId))
        .filter(
          (dep) =>
            dep && dep.status !== "Completed" && dep.status !== "Not Applicable"
        );
      if (unfinishedDeps.length > 0) {
        throw new Error(
          `Cannot mark task complete until dependency task(s) finish: ${unfinishedDeps
            .map((d) => d!.title)
            .join(", ")}.`
        );
      }
    }

    if (nextApprovalRequired && !nextApprovedBy) {
      throw new Error(
        "Cannot mark task complete: required approval sign-off is missing. Move to Awaiting Approval or record approval first."
      );
    }

    if (nextDeliverable && nextDeliverable.trim().length > 0 && !nextDeliverableConfirmed) {
      throw new Error(
        `Cannot mark task complete before confirming expected deliverable: "${nextDeliverable}".`
      );
    }
  }

  const completionDate =
    nextStatus === "Completed"
      ? existing.completion_date ?? new Date().toISOString()
      : null;

  const nextApprovedAt =
    patch.approved_by && !existing.approved_at
      ? new Date().toISOString()
      : patch.approved_at !== undefined
      ? patch.approved_at
      : existing.approved_at;

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("tasks")
      .update({
        title: patch.title ?? existing.title,
        description:
          patch.description !== undefined ? patch.description : existing.description,
        category: patch.category ?? existing.category,
        phase: patch.phase !== undefined ? patch.phase : existing.phase,
        project_id:
          patch.project_id !== undefined ? patch.project_id : existing.project_id,
        priority: patch.priority ?? existing.priority,
        assigned_team_id:
          patch.assigned_team_id !== undefined
            ? patch.assigned_team_id
            : existing.assigned_team_id,
        assigned_team_name:
          patch.assigned_team_name !== undefined
            ? patch.assigned_team_name
            : existing.assigned_team_name,
        accountable_owner_id:
          patch.accountable_owner_id !== undefined
            ? patch.accountable_owner_id
            : existing.accountable_owner_id,
        assigned_responsibility:
          patch.assigned_responsibility !== undefined
            ? patch.assigned_responsibility
            : existing.assigned_responsibility,
        collaborator_ids: patch.collaborator_ids ?? existing.collaborator_ids,
        collaborator_names: patch.collaborator_names ?? existing.collaborator_names,
        start_date: patch.start_date !== undefined ? patch.start_date : existing.start_date,
        due_date: patch.due_date !== undefined ? patch.due_date : existing.due_date,
        relative_deadline_guidance:
          patch.relative_deadline_guidance !== undefined
            ? patch.relative_deadline_guidance
            : existing.relative_deadline_guidance,
        status: nextStatus,
        deliverable: nextDeliverable,
        deliverable_confirmed: nextDeliverableConfirmed,
        approval_required: nextApprovalRequired,
        approved_by: nextApprovedBy,
        approved_at: nextApprovedAt,
        is_recurring_weekly:
          patch.is_recurring_weekly !== undefined
            ? patch.is_recurring_weekly
            : existing.is_recurring_weekly,
        related_label:
          patch.related_label !== undefined
            ? patch.related_label
            : existing.related_label,
        completion_date: completionDate,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;

    if (patch.dependency_ids !== undefined) {
      await supabase.from("task_dependencies").delete().eq("task_id", id);
      if (patch.dependency_ids.length > 0) {
        await supabase.from("task_dependencies").insert(
          patch.dependency_ids
            .filter((depId) => depId !== id)
            .map((depId) => ({ task_id: id, depends_on_task_id: depId }))
        );
      }
    }

    await syncProjectProgress(session, data.project_id);
    await logActivity(session, {
      action_type:
        nextStatus === "Completed" && existing.status !== "Completed"
          ? "task_completed"
          : "task_updated",
      entity_type: "task",
      entity_id: id,
      entity_title: data.title,
      details: patch.status ? `Status -> ${nextStatus}` : null,
      data_classification: existing.data_classification,
    });
    return {
      ...(data as TaskRecord),
      dependency_ids: nextDeps,
      comments: existing.comments ?? [],
      attachments: existing.attachments ?? [],
    };
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.tasks.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error("Task not found.");
  store.tasks[idx] = {
    ...store.tasks[idx],
    ...patch,
    id,
    status: nextStatus,
    deliverable: nextDeliverable,
    deliverable_confirmed: nextDeliverableConfirmed,
    approval_required: nextApprovalRequired,
    approved_by: nextApprovedBy,
    approved_at: nextApprovedAt,
    dependency_ids: nextDeps,
    completion_date: completionDate,
    updated_at: new Date().toISOString(),
  };

  await syncProjectProgress(session, store.tasks[idx].project_id);

  if (nextStatus === "Awaiting Approval" && existing.status !== "Awaiting Approval") {
    await pushNotification(session, {
      kind: "approval_requested",
      title: "Task awaiting approval",
      message: `${store.tasks[idx].title} moved to Awaiting Approval.`,
      link_href: "/tasks",
    });
  }

  await logActivity(session, {
    action_type:
      nextStatus === "Completed" && existing.status !== "Completed"
        ? "task_completed"
        : "task_updated",
    entity_type: "task",
    entity_id: id,
    entity_title: store.tasks[idx].title,
    details: patch.status ? `Status -> ${nextStatus}` : null,
    data_classification: store.tasks[idx].data_classification,
  });
  return store.tasks[idx];
}

export async function deleteTask(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  const tasks = await listTasks(session);
  const existing = tasks.find((t) => t.id === id);
  if (!existing) throw new Error("Task not found.");
  if (role === "Team Member" && existing.created_by !== session.userId) {
    assertRole(role, ["Admin", "Project Lead"], "delete tasks created by others");
  }

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) throw error;
  } else {
    const store = getOrCreateDemoStore(session);
    store.tasks = store.tasks.filter((t) => t.id !== id && t.parent_task_id !== id);
  }

  await syncProjectProgress(session, existing.project_id);

  await logActivity(session, {
    action_type: "task_deleted",
    entity_type: "task",
    entity_id: id,
    entity_title: existing.title,
    data_classification: existing.data_classification,
  });
}

export async function addTaskComment(
  session: WorkspaceSession,
  taskId: string,
  body: string
): Promise<TaskCommentRecord> {
  const now = new Date().toISOString();
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("task_comments")
      .insert({
        task_id: taskId,
        workspace_id: workspace.id,
        author_id: session.userId,
        author_name: session.fullName,
        body,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as TaskCommentRecord;
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) throw new Error("Task not found.");
  const comment: TaskCommentRecord = {
    id: crypto.randomUUID(),
    task_id: taskId,
    author_name: session.fullName,
    body,
    created_at: now,
  };
  store.tasks[idx].comments = [...(store.tasks[idx].comments ?? []), comment];
  return comment;
}

export async function addTaskAttachment(
  session: WorkspaceSession,
  taskId: string,
  label: string,
  url: string
): Promise<TaskAttachmentRecord> {
  const now = new Date().toISOString();
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("task_attachments")
      .insert({
        task_id: taskId,
        label,
        url,
        added_by: session.fullName,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as TaskAttachmentRecord;
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) throw new Error("Task not found.");
  const att: TaskAttachmentRecord = {
    id: crypto.randomUUID(),
    task_id: taskId,
    label,
    url,
    added_by: session.fullName,
    created_at: now,
  };
  store.tasks[idx].attachments = [...(store.tasks[idx].attachments ?? []), att];
  return att;
}
