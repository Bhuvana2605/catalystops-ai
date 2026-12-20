import type { WorkspaceSession } from "@/lib/auth/session";
import { createEvent } from "@/lib/data/events";
import {
  createProject,
  createTasksBatch,
  listProjects,
  listTasks,
  updateProject,
} from "@/lib/data/projects-tasks";
import {
  assertRole,
  getActiveWorkspaceContext,
  getOrCreateDemoStore,
  logActivity,
} from "@/lib/data/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getOfficialSeedTemplates } from "@/lib/templates/seed-templates";
import type {
  EventFormat,
  TaskPriority,
  TaskRecord,
  TemplatePhaseDef,
  TemplateRecord,
} from "@/lib/types";
import { calculateAnchorDate, normaliseOrgName } from "@/lib/utils";

export async function listTemplates(
  session: WorkspaceSession
): Promise<TemplateRecord[]> {
  const official = getOfficialSeedTemplates();

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data: tplRows } = await supabase
      .from("templates")
      .select("*")
      .or(`is_protected.eq.true,workspace_id.eq.${workspace.id},created_by.eq.${session.userId}`)
      .order("created_at", { ascending: false });

    if (!tplRows || tplRows.length === 0) return official;

    const ids = tplRows.map((t: { id: string }) => t.id);
    const [phaseRes, taskRes] = await Promise.all([
      supabase.from("template_phases").select("*").in("template_id", ids).order("sort_order", { ascending: true }),
      supabase.from("template_tasks").select("*").in("template_id", ids).order("sort_order", { ascending: true }),
    ]);

    const phasesByTpl = new Map<string, TemplatePhaseDef[]>();
    const tasksByPhase = new Map<string, TemplatePhaseDef["tasks"]>();

    for (const tk of (taskRes.data ?? []) as Array<Record<string, unknown>>) {
      const pid = tk.phase_id as string;
      const list = tasksByPhase.get(pid) ?? [];
      list.push(tk as unknown as TemplatePhaseDef["tasks"][number]);
      tasksByPhase.set(pid, list);
    }

    for (const ph of (phaseRes.data ?? []) as Array<Record<string, unknown>>) {
      const tid = ph.template_id as string;
      const list = phasesByTpl.get(tid) ?? [];
      list.push({
        id: ph.id as string,
        name: ph.name as string,
        section_group: (ph.section_group as string) || (ph.name as string),
        sort_order: Number(ph.sort_order ?? 0),
        tasks: tasksByPhase.get(ph.id as string) ?? [],
      });
      phasesByTpl.set(tid, list);
    }

    const customList: TemplateRecord[] = tplRows
      .filter((r: { is_protected?: boolean }) => !r.is_protected)
      .map((r: Record<string, unknown>) => ({
        ...(r as unknown as TemplateRecord),
        phases: phasesByTpl.get(r.id as string) ?? [],
      }));

    return [...official, ...customList];
  }

  return [...getOrCreateDemoStore(session).templates];
}

export async function createCustomTemplate(
  session: WorkspaceSession,
  input: {
    name: string;
    description: string;
    category: string;
    applicable_event_types: string[];
    owner_placeholders?: Array<{ key: string; default_role: string }>;
    timeline_guide?: Array<{ relative_timing: string; milestone: string }>;
    completion_rules?: string[];
    completion_checklist?: string[];
    is_shared?: boolean;
    is_ai_generated?: boolean;
    phases: TemplatePhaseDef[];
  }
): Promise<TemplateRecord> {
  const { workspace, role } = await getActiveWorkspaceContext(session);
  const canShare = role === "Admin" || role === "Project Lead";
  const isShared = Boolean(input.is_shared && canShare);
  const now = new Date().toISOString();

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: tpl, error } = await supabase
      .from("templates")
      .insert({
        workspace_id: workspace.id,
        name: input.name,
        description: input.description,
        category: input.category,
        applicable_event_types: input.applicable_event_types,
        template_version: 1,
        original_source_document: null,
        owner_placeholders: input.owner_placeholders ?? [],
        timeline_guide: input.timeline_guide ?? [],
        completion_rules: input.completion_rules ?? [],
        completion_checklist: input.completion_checklist ?? [],
        is_protected: false,
        is_shared: isShared,
        is_ai_generated: Boolean(input.is_ai_generated),
        created_by: session.userId,
      })
      .select("*")
      .single();
    if (error) throw error;

    const savedPhases: TemplatePhaseDef[] = [];
    for (let pIdx = 0; pIdx < input.phases.length; pIdx++) {
      const ph = input.phases[pIdx];
      const { data: phaseRow, error: pErr } = await supabase
        .from("template_phases")
        .insert({
          template_id: tpl.id,
          name: ph.name,
          section_group: ph.section_group || ph.name,
          sort_order: pIdx + 1,
        })
        .select("*")
        .single();
      if (pErr) throw pErr;

      const taskRows = ph.tasks.map((tk, tIdx) => ({
        template_id: tpl.id,
        phase_id: phaseRow.id,
        title: tk.title,
        description: tk.description || "",
        default_owner_placeholder: tk.default_owner_placeholder || "Person A",
        relative_deadline_guidance: tk.relative_deadline_guidance || "Planning phase",
        relative_offset_days: tk.relative_offset_days ?? null,
        anchor_type: tk.anchor_type || "manual",
        deliverable: tk.deliverable ?? null,
        dependency_titles: tk.dependency_titles ?? [],
        default_priority: tk.default_priority || "Medium",
        is_optional: Boolean(tk.is_optional),
        applicable_event_types: tk.applicable_event_types ?? input.applicable_event_types,
        is_recurring_weekly: Boolean(tk.is_recurring_weekly),
        platform_tag: tk.platform_tag ?? null,
        completion_rule: tk.completion_rule ?? null,
        sort_order: tIdx + 1,
      }));
      const { data: insertedTasks } = taskRows.length
        ? await supabase.from("template_tasks").insert(taskRows).select("*")
        : { data: [] };

      savedPhases.push({
        id: phaseRow.id,
        name: phaseRow.name,
        section_group: phaseRow.section_group,
        sort_order: phaseRow.sort_order,
        tasks: (insertedTasks ?? []) as TemplatePhaseDef["tasks"],
      });
    }

    await logActivity(session, {
      action_type: "template_created",
      entity_type: "template",
      entity_id: tpl.id,
      entity_title: tpl.name,
      data_classification: input.is_ai_generated ? "AI Generated" : "User Provided",
    });

    return {
      ...(tpl as unknown as TemplateRecord),
      phases: savedPhases,
    };
  }

  const store = getOrCreateDemoStore(session);
  const newId = `tpl-custom-${crypto.randomUUID().slice(0, 8)}`;
  const phases: TemplatePhaseDef[] = input.phases.map((ph, pIdx) => ({
    ...ph,
    id: ph.id || `${newId}-phase-${pIdx + 1}`,
    sort_order: pIdx + 1,
    tasks: ph.tasks.map((tk, tIdx) => ({
      ...tk,
      id: tk.id || `${newId}-task-${pIdx + 1}-${tIdx + 1}`,
    })),
  }));

  const created: TemplateRecord = {
    id: newId,
    workspace_id: workspace.id,
    name: input.name,
    description: input.description,
    category: input.category,
    applicable_event_types: input.applicable_event_types,
    template_version: 1,
    original_source_document: null,
    owner_placeholders: input.owner_placeholders ?? [],
    project_detail_fields: [],
    approval_procurement_items: [],
    timeline_guide: input.timeline_guide ?? [],
    completion_rules: input.completion_rules ?? [],
    completion_checklist: input.completion_checklist ?? [],
    is_protected: false,
    is_shared: isShared,
    is_ai_generated: Boolean(input.is_ai_generated),
    created_by: session.userId,
    phases,
    created_at: now,
    updated_at: now,
  };

  store.templates.push(created);
  await logActivity(session, {
    action_type: "template_created",
    entity_type: "template",
    entity_id: created.id,
    entity_title: created.name,
    data_classification: input.is_ai_generated ? "AI Generated" : "User Provided",
  });
  return created;
}

export async function duplicateTemplate(
  session: WorkspaceSession,
  sourceTemplateId: string,
  newName?: string
): Promise<TemplateRecord> {
  const all = await listTemplates(session);
  const source = all.find((t) => t.id === sourceTemplateId);
  if (!source) throw new Error("Source template not found.");

  return createCustomTemplate(session, {
    name: newName?.trim() || `${source.name} (Custom Copy)`,
    description: source.description,
    category: source.category,
    applicable_event_types: [...source.applicable_event_types],
    owner_placeholders: [...source.owner_placeholders],
    timeline_guide: [...source.timeline_guide],
    completion_rules: [...source.completion_rules],
    completion_checklist: [...source.completion_checklist],
    is_shared: false,
    is_ai_generated: false,
    phases: source.phases.map((ph) => ({
      ...ph,
      id: "",
      tasks: ph.tasks.map((tk) => ({ ...tk, id: "" })),
    })),
  });
}

export async function updateCustomTemplate(
  session: WorkspaceSession,
  id: string,
  patch: Partial<TemplateRecord>
): Promise<TemplateRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  const all = await listTemplates(session);
  const existing = all.find((t) => t.id === id);
  if (!existing) throw new Error("Template not found.");
  if (existing.is_protected) {
    throw new Error(
      "Official reference templates are protected from modification. Duplicate the template to customise it."
    );
  }
  if (existing.is_shared && role === "Team Member" && existing.created_by !== session.userId) {
    assertRole(role, ["Admin", "Project Lead"], "edit shared templates");
  }

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("templates")
      .update({
        name: patch.name ?? existing.name,
        description: patch.description ?? existing.description,
        category: patch.category ?? existing.category,
        applicable_event_types:
          patch.applicable_event_types ?? existing.applicable_event_types,
        is_shared: patch.is_shared ?? existing.is_shared,
        template_version: existing.template_version + 1,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;

    if (patch.phases) {
      await supabase.from("template_phases").delete().eq("template_id", id);
      for (let pIdx = 0; pIdx < patch.phases.length; pIdx++) {
        const ph = patch.phases[pIdx];
        const { data: phRow } = await supabase
          .from("template_phases")
          .insert({
            template_id: id,
            name: ph.name,
            section_group: ph.section_group || ph.name,
            sort_order: pIdx + 1,
          })
          .select("*")
          .single();
        if (phRow && ph.tasks.length > 0) {
          await supabase.from("template_tasks").insert(
            ph.tasks.map((tk, tIdx) => ({
              template_id: id,
              phase_id: phRow.id,
              title: tk.title,
              description: tk.description || "",
              default_owner_placeholder: tk.default_owner_placeholder || "Person A",
              relative_deadline_guidance: tk.relative_deadline_guidance || "",
              relative_offset_days: tk.relative_offset_days ?? null,
              anchor_type: tk.anchor_type || "manual",
              deliverable: tk.deliverable ?? null,
              dependency_titles: tk.dependency_titles ?? [],
              default_priority: tk.default_priority || "Medium",
              is_optional: Boolean(tk.is_optional),
              applicable_event_types: tk.applicable_event_types ?? [],
              is_recurring_weekly: Boolean(tk.is_recurring_weekly),
              platform_tag: tk.platform_tag ?? null,
              completion_rule: tk.completion_rule ?? null,
              sort_order: tIdx + 1,
            }))
          );
        }
      }
    }

    const updatedList = await listTemplates(session);
    return (
      updatedList.find((t) => t.id === id) ?? {
        ...(data as unknown as TemplateRecord),
        phases: patch.phases ?? existing.phases,
      }
    );
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.templates.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error("Template not found.");
  store.templates[idx] = {
    ...store.templates[idx],
    ...patch,
    id,
    is_protected: false,
    template_version: store.templates[idx].template_version + 1,
    updated_at: new Date().toISOString(),
  };
  return store.templates[idx];
}

export async function deleteCustomTemplate(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  const all = await listTemplates(session);
  const existing = all.find((t) => t.id === id);
  if (!existing) throw new Error("Template not found.");
  if (existing.is_protected) {
    throw new Error("Official reference templates are protected and cannot be deleted.");
  }
  if (existing.created_by !== session.userId) {
    assertRole(role, ["Admin"], "delete workspace templates");
  }

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase.from("templates").delete().eq("id", id);
  } else {
    const store = getOrCreateDemoStore(session);
    store.templates = store.templates.filter((t) => t.id !== id);
  }
}

export async function saveProjectAsTemplate(
  session: WorkspaceSession,
  projectId: string,
  templateName: string,
  isShared = false
): Promise<TemplateRecord> {
  const [projects, tasks] = await Promise.all([
    listProjects(session),
    listTasks(session),
  ]);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const projectTasks = tasks.filter(
    (t) => t.project_id === projectId && t.status !== "Not Applicable"
  );

  const phaseMap = new Map<string, TaskRecord[]>();
  for (const t of projectTasks) {
    const ph = t.phase || t.category || "General Tasks";
    phaseMap.set(ph, [...(phaseMap.get(ph) ?? []), t]);
  }

  const phases: TemplatePhaseDef[] = Array.from(phaseMap.entries()).map(
    ([phaseName, list], idx) => ({
      id: "",
      name: phaseName,
      section_group: phaseName,
      sort_order: idx + 1,
      tasks: list.map((t) => ({
        id: "",
        title: t.title,
        description: t.description || "",
        default_owner_placeholder: t.assigned_responsibility || "Person A",
        relative_deadline_guidance: t.relative_deadline_guidance || "Manual",
        relative_offset_days: null,
        anchor_type: "manual",
        deliverable: t.deliverable,
        dependency_titles: [],
        default_priority: t.priority,
        is_optional: false,
        applicable_event_types: [project.event_type || "One-day Event"],
        is_recurring_weekly: t.is_recurring_weekly,
        platform_tag: null,
        completion_rule: null,
      })),
    })
  );

  return createCustomTemplate(session, {
    name: templateName.trim() || `${project.name} Template`,
    description: `Saved from project "${project.name}" (${projectTasks.length} tasks).`,
    category: project.event_type || "Custom Project Template",
    applicable_event_types: [project.event_type || "One-day Event"],
    is_shared: isShared,
    phases,
  });
}

export async function applyTemplateToProject(
  session: WorkspaceSession,
  input: {
    templateId: string;
    existingProjectId?: string | null;
    projectName?: string;
    projectDescription?: string | null;
    eventMode: "existing" | "new" | "none";
    existingEventId?: string | null;
    newEvent?: {
      title: string;
      category: string;
      event_date?: string | null;
      venue?: string | null;
      event_format?: EventFormat | null;
    };
    eventType?: string;
    eventFormat?: EventFormat | null;
    leadMemberId?: string | null;
    leadName?: string | null;
    anchors: {
      event_start?: string | null;
      event_end?: string | null;
      registration_open?: string | null;
      registration_close?: string | null;
      submission_deadline?: string | null;
    };
    ownerMapping: Record<string, { memberId?: string | null; memberName?: string | null }>;
    selectedTaskIds: string[];
    customDueDates?: Record<string, string | null>;
    customPriorities?: Record<string, TaskPriority>;
    duplicateResolution?: "merge" | "retain";
  }
): Promise<{
  projectId: string;
  eventId: string | null;
  createdTasks: TaskRecord[];
  mergedDuplicateCount: number;
}> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin", "Project Lead"], "apply templates to projects");

  const templates = await listTemplates(session);
  const template = templates.find((t) => t.id === input.templateId);
  if (!template) throw new Error("Template not found.");

  let eventId: string | null = null;
  let eventLabel: string | null = null;

  if (input.eventMode === "existing" && input.existingEventId) {
    eventId = input.existingEventId;
  } else if (input.eventMode === "new" && input.newEvent?.title?.trim()) {
    const ev = await createEvent(session, {
      title: input.newEvent.title.trim(),
      category: input.newEvent.category || input.eventType || "Workshop",
      event_date: input.newEvent.event_date || input.anchors.event_start?.slice(0, 10) || null,
      start_at: input.anchors.event_start || null,
      end_at: input.anchors.event_end || null,
      venue: input.newEvent.venue || null,
      event_format: input.newEvent.event_format || input.eventFormat || null,
      status: "Planned",
      data_classification: session.isDemoUser ? "Simulated" : "User Provided",
    });
    eventId = ev.id;
    eventLabel = ev.title;
  }

  let projectId = input.existingProjectId || null;
  if (!projectId) {
    const proj = await createProject(session, {
      name: input.projectName?.trim() || `${template.name} Project`,
      description: input.projectDescription ?? null,
      related_event_id: eventId,
      related_event_title: eventLabel,
      event_type: input.eventType || template.applicable_event_types[0] || "Workshop",
      event_format: input.eventFormat ?? null,
      lead_member_id: input.leadMemberId ?? null,
      lead_name: input.leadName ?? session.fullName,
      start_date: input.anchors.event_start?.slice(0, 10) || null,
      end_date: input.anchors.event_end?.slice(0, 10) || null,
      registration_open_at: input.anchors.registration_open ?? null,
      registration_close_at: input.anchors.registration_close ?? null,
      submission_deadline_at: input.anchors.submission_deadline ?? null,
      status: "Active",
      applied_template_ids: [template.id],
      approval_tracker: template.approval_procurement_items.map((row) => ({
        item: row.item,
        approver: row.approver,
        status: "Pending",
        supplier_quote: row.supplier_quote,
        quantity: row.quantity,
        approved_cost: row.approved_cost,
        due_delivery_date: row.due_delivery_date,
      })),
    });
    projectId = proj.id;
  } else {
    const projects = await listProjects(session);
    const existingProj = projects.find((p) => p.id === projectId);
    if (existingProj) {
      await updateProject(session, projectId, {
        applied_template_ids: Array.from(
          new Set([...existingProj.applied_template_ids, template.id])
        ),
      });
    }
  }

  const existingTasks = (await listTasks(session)).filter(
    (t) => t.project_id === projectId
  );
  const existingTitlesNorm = new Set(
    existingTasks.map((t) => normaliseOrgName(t.title))
  );

  const selectedSet = new Set(input.selectedTaskIds);
  const toCreate: Array<
    Partial<TaskRecord> & { title: string; _dependency_titles?: string[] }
  > = [];
  let mergedDuplicateCount = 0;

  for (const phase of template.phases) {
    for (const def of phase.tasks) {
      if (!selectedSet.has(def.id)) continue;

      if (
        input.duplicateResolution === "merge" &&
        existingTitlesNorm.has(normaliseOrgName(def.title))
      ) {
        mergedDuplicateCount += 1;
        continue;
      }

      const mappedOwner =
        input.ownerMapping[def.default_owner_placeholder] ??
        input.ownerMapping[def.default_owner_placeholder.split("/")[0]?.trim()] ??
        null;

      const overrideDate = input.customDueDates?.[def.id];
      const calculatedDate =
        overrideDate !== undefined
          ? overrideDate
          : calculateAnchorDate({
              anchorType: def.anchor_type,
              offsetDays: def.relative_offset_days,
              anchors: input.anchors,
            });

      toCreate.push({
        project_id: projectId,
        phase: phase.name,
        title: def.title,
        description: def.description,
        category: template.category,
        related_event_id: eventId,
        related_label: eventLabel,
        accountable_owner_id: mappedOwner?.memberId ?? null,
        assigned_responsibility:
          mappedOwner?.memberName ?? def.default_owner_placeholder,
        priority: input.customPriorities?.[def.id] ?? def.default_priority,
        due_date: calculatedDate,
        relative_deadline_guidance: def.relative_deadline_guidance,
        status: "Not Started",
        deliverable: def.deliverable,
        deliverable_confirmed: false,
        approval_required:
          def.title.toLowerCase().includes("approve") ||
          def.title.toLowerCase().includes("approval"),
        is_recurring_weekly: def.is_recurring_weekly,
        creation_source: `Template: ${template.name}`,
        data_classification: session.isDemoUser ? "Simulated" : "User Provided",
        _dependency_titles: def.dependency_titles,
      });
    }
  }

  const createdTasks = await createTasksBatch(
    session,
    toCreate,
    "template_applied"
  );

  // Link intra-template dependencies by title match
  if (createdTasks.length > 0) {
    const titleToId = new Map<string, string>();
    for (const t of [...existingTasks, ...createdTasks]) {
      titleToId.set(normaliseOrgName(t.title), t.id);
    }
    const { updateTask } = await import("@/lib/data/projects-tasks");
    for (let i = 0; i < createdTasks.length; i++) {
      const depTitles = toCreate[i]?._dependency_titles ?? [];
      const depIds = depTitles
        .map((dt) => titleToId.get(normaliseOrgName(dt)))
        .filter((v): v is string => Boolean(v && v !== createdTasks[i].id));
      if (depIds.length > 0) {
        await updateTask(session, createdTasks[i].id, { dependency_ids: depIds });
        createdTasks[i].dependency_ids = depIds;
      }
    }
  }

  return {
    projectId,
    eventId,
    createdTasks,
    mergedDuplicateCount,
  };
}
