import { describe, expect, it } from "vitest";
import publicSeed from "../../data/devcatalyst-public-seed.json";
import { generateTextWithGemini } from "@/lib/ai/gemini";
import {
  aiTemplateGenerationOutputSchema,
  taskExtractionOutputSchema,
} from "@/lib/ai/schemas";
import type { WorkspaceSession } from "@/lib/auth/session";
import {
  applyTemplateToProject,
  checkOutreachDuplicates,
  createCommunityCollab,
  createOutreachRecord,
  createProject,
  createTasksBatch,
  deleteCommunityCollab,
  deleteCustomTemplate,
  deleteEvent,
  deleteProject,
  duplicateTemplate,
  generateIcsCalendar,
  getDashboardMetrics,
  getUnifiedCalendarData,
  inviteWorkspaceMember,
  listCommunityCollabs,
  listEvents,
  listProjects,
  listTasks,
  listTemplates,
  searchKnowledgeRecords,
  updateCommunityCollab,
  updateCustomTemplate,
  updateEvent,
  updateMemberRoleAndTeams,
  updateOutreachRecord,
  updateTask,
} from "@/lib/data/repository";
import { getOrCreateDemoStore } from "@/lib/data/store";
import {
  calculateAnchorDate,
  calculateProjectProgress,
  displayOrUnavailable,
  isTaskOverdue,
} from "@/lib/utils";

function makeDemoSession(id: string): WorkspaceSession {
  return {
    mode: "demo",
    userId: id,
    email: `${id}@demo.local`,
    fullName: `Demo Admin (${id})`,
    isDemoUser: true,
  };
}

describe("DevCatalyst Public Seed Integrity", () => {
  it("contains 16 gallery folders (15 events + 1 community folder) totalling 111 photos", () => {
    expect(publicSeed.events).toHaveLength(16);
    const communityFolders = publicSeed.events.filter((e) => e.is_community_folder);
    expect(communityFolders).toHaveLength(1);
    expect(communityFolders[0].title).toBe("Community Moments");

    const totalPhotos = publicSeed.events.reduce((sum, e) => sum + e.photo_count, 0);
    expect(totalPhotos).toBe(111);
  });

  it("includes source_url, extracted_at, and Public Verified on all public records", () => {
    for (const ev of publicSeed.events) {
      expect(ev.source_url).toBeTruthy();
      expect(ev.extracted_at).toBeTruthy();
      expect(ev.data_classification).toBe("Public Verified");
    }
    for (const ptr of publicSeed.partners) {
      expect(ptr.source_url).toBeTruthy();
      expect(ptr.extracted_at).toBeTruthy();
      expect(ptr.data_classification).toBe("Public Verified");
      expect(ptr.pipeline_stage).toBeNull();
    }
  });
});

describe("Lossless 4-Document Template Library & Wizard", () => {
  it("imports all 4 official templates with exact task counts and protection", async () => {
    const user = makeDemoSession("tpl-verify");
    const templates = await listTemplates(user);
    const protectedTpls = templates.filter((t) => t.is_protected);
    expect(protectedTpls).toHaveLength(4);

    const byId = new Map(protectedTpls.map((t) => [t.id, t]));
    const tplA = byId.get("tpl-event-planning-checklist")!;
    const tplB = byId.get("tpl-social-media-checklist")!;
    const tplC = byId.get("tpl-hackathon-management")!;
    const tplD = byId.get("tpl-reusable-event")!;

    expect(tplA.phases).toHaveLength(16);
    expect(tplA.phases.reduce((s, p) => s + p.tasks.length, 0)).toBe(71);

    expect(tplB.phases).toHaveLength(4);
    expect(tplB.phases.reduce((s, p) => s + p.tasks.length, 0)).toBe(25);
    expect(
      tplB.phases.flatMap((p) => p.tasks).filter((t) => t.is_recurring_weekly)
    ).toHaveLength(3);

    expect(tplC.phases).toHaveLength(9);
    expect(tplC.phases.reduce((s, p) => s + p.tasks.length, 0)).toBe(95);

    expect(tplD.phases).toHaveLength(9);
    expect(tplD.phases.reduce((s, p) => s + p.tasks.length, 0)).toBe(103);

    await expect(
      updateCustomTemplate(user, tplC.id, { name: "Tampered" })
    ).rejects.toThrow(/protected/i);
    await expect(deleteCustomTemplate(user, tplC.id)).rejects.toThrow(/protected/i);
  });

  it("duplicates protected templates safely and calculates anchor dates only when known", async () => {
    const user = makeDemoSession("tpl-apply");
    const copy = await duplicateTemplate(user, "tpl-social-media-checklist", "My Social Copy");
    expect(copy.is_protected).toBe(false);
    expect(copy.name).toBe("My Social Copy");

    expect(
      calculateAnchorDate({
        anchorType: "event_start",
        offsetDays: -7,
        anchors: { event_start: "2027-01-20" },
      })
    ).toBe("2027-01-13");

    expect(
      calculateAnchorDate({
        anchorType: "event_start",
        offsetDays: -7,
        anchors: { event_start: null },
      })
    ).toBeNull();

    expect(
      calculateAnchorDate({
        anchorType: "manual",
        offsetDays: null,
        anchors: { event_start: "2027-01-20" },
      })
    ).toBeNull();

    const templates = await listTemplates(user);
    const tplB = templates.find((t) => t.id === "tpl-social-media-checklist")!;
    const selectedIds = tplB.phases.flatMap((p) => p.tasks.map((t) => t.id));

    const applied = await applyTemplateToProject(user, {
      templateId: tplB.id,
      projectName: "January Meetup Social Delivery",
      eventMode: "none",
      eventType: "Workshop",
      anchors: { event_start: "2027-01-20", event_end: "2027-01-20" },
      ownerMapping: {
        "Social Media Lead": { memberName: "Workspace Admin" },
      },
      selectedTaskIds: selectedIds,
    });

    expect(applied.createdTasks).toHaveLength(25);
    expect(applied.createdTasks[0].assigned_responsibility).toBe("Workspace Admin");

    // Re-applying same template to existing project with merge skips all 25 duplicates
    const secondApply = await applyTemplateToProject(user, {
      templateId: tplB.id,
      existingProjectId: applied.projectId,
      eventMode: "none",
      anchors: { event_start: "2027-01-20" },
      ownerMapping: {},
      selectedTaskIds: selectedIds,
      duplicateResolution: "merge",
    });
    expect(secondApply.mergedDuplicateCount).toBe(25);
    expect(secondApply.createdTasks).toHaveLength(0);
  });
});

describe("Tasks, Progress Exclusion, Overdue & Completion Guardrails", () => {
  it("excludes Not Applicable tasks from project progress and overdue calculation", () => {
    const ref = new Date("2026-12-16T12:00:00Z");
    expect(isTaskOverdue({ due_date: "2026-12-15", status: "Not Started" }, ref)).toBe(true);
    expect(isTaskOverdue({ due_date: "2026-12-15", status: "Completed" }, ref)).toBe(false);
    expect(isTaskOverdue({ due_date: "2026-12-15", status: "Not Applicable" }, ref)).toBe(false);

    const progress = calculateProjectProgress([
      { status: "Completed" },
      { status: "Not Started" },
      { status: "Not Applicable" },
      { status: "Not Applicable" },
    ]);
    expect(progress).toBe(50);
  });

  it("blocks completing a task when deliverable confirmation, approval, or dependency is unmet", async () => {
    const user = makeDemoSession("task-guardrails");
    const [depTask, mainTask] = await createTasksBatch(user, [
      { title: "Prerequisite Task", status: "Not Started" },
      {
        title: "Protected Completion Task",
        status: "In Progress",
        deliverable: "Signed checklist",
        deliverable_confirmed: false,
        approval_required: true,
      },
    ]);

    await updateTask(user, mainTask.id, { dependency_ids: [depTask.id] });

    // Blocked by unfinished dependency
    await expect(
      updateTask(user, mainTask.id, { status: "Completed" })
    ).rejects.toThrow(/dependency/i);

    await updateTask(user, depTask.id, { status: "Completed" });

    // Blocked by missing approval
    await expect(
      updateTask(user, mainTask.id, { status: "Completed" })
    ).rejects.toThrow(/approval/i);

    await updateTask(user, mainTask.id, { approved_by: "Admin User" });

    // Blocked by unconfirmed deliverable
    await expect(
      updateTask(user, mainTask.id, { status: "Completed" })
    ).rejects.toThrow(/deliverable/i);

    const finished = await updateTask(user, mainTask.id, {
      deliverable_confirmed: true,
      status: "Completed",
    });
    expect(finished.status).toBe("Completed");
  });
});

describe("Outreach Duplicate Detection & Admin Approval Workflow", () => {
  it("detects duplicate organisations/emails and enforces Admin-only approval without auto-sending", async () => {
    const user = makeDemoSession("outreach-test");

    await createOutreachRecord(user, {
      organisation_name: "Acme Cloud Labs",
      organisation_website: "https://acmecloud.example.org",
      business_email: "partnerships@acmecloud.example.org",
      outreach_purpose: "Workshop collaboration",
    });

    const dups = await checkOutreachDuplicates(user, {
      organisation_name: "Acme Cloud Labs",
      organisation_website: "https://acmecloud.example.org",
      business_email: "partnerships@acmecloud.example.org",
    });
    expect(dups.length).toBeGreaterThan(0);

    const created = await createOutreachRecord(user, {
      organisation_name: "Test Partner Corp",
      business_email: "hello@testpartner.example.org",
      outreach_purpose: "Hackathon sponsorship",
      email_subject: "Collaboration Invite",
      email_body: "Hello team, reaching out to explore sponsorship.",
    });

    const submitted = await updateOutreachRecord(user, created.id, {
      action: "submit_for_approval",
    });
    expect(submitted.status).toBe("Awaiting Approval");

    const approved = await updateOutreachRecord(user, created.id, {
      action: "approve",
    });
    expect(approved.approval_status).toBe("Approved");
    expect(approved.status).toBe("Approved");
    expect(approved.actual_sent_date).toBeNull();

    // Switch demo member role to Team Member to verify server permission enforcement
    const store = getOrCreateDemoStore(user);
    store.members[0].role = "Team Member";

    await expect(
      updateOutreachRecord(user, created.id, { action: "approve" })
    ).rejects.toThrow(/Permission denied/i);

    await expect(
      inviteWorkspaceMember(user, {
        email: "new@example.org",
        role: "Team Member",
        team_ids: [],
      })
    ).rejects.toThrow(/Permission denied/i);
  });
});

describe("Overview Metrics, Unified Calendar & Isolation", () => {
  it("computes honest metrics with confirmed attendance and excludes Community Moments", async () => {
    const user = makeDemoSession("metrics-check");
    const metrics = await getDashboardMetrics(user);
    expect(metrics.portfolio.totalEventsConducted).toBe(15);
    expect(metrics.portfolio.communityFolderCount).toBe(1);
    expect(metrics.portfolio.attendanceCoverageEvents).toBe(5);
    expect(metrics.portfolio.totalConfirmedAttendance).toBe(2580);
    expect(metrics.portfolio.publiclyDocumentedCollaborators).toBe(14);
    expect(metrics.charts.attendanceByEvent).toHaveLength(5);
    const byEvent = new Map(
      metrics.charts.attendanceByEvent.map((item) => [item.event, item])
    );
    expect(byEvent.get("AWS SCD 2026")?.attendance).toBe(300);
    expect(byEvent.get("Beacons AI Foundry 2K26")?.attendance).toBe(80);
    expect(byEvent.get("SIH25")?.label).toBe("800–900");
    expect(byEvent.get("SIH26")?.label).toBe("800–900");
    expect(byEvent.get("SummerSaaS 2026")?.label).toBe("500+");
  });

  it("keeps undated historical events off the calendar grid and syncs task deadline changes", async () => {
    const user = makeDemoSession("calendar-check");
    const [task] = await createTasksBatch(user, [
      { title: "Calendar Linked Task", due_date: "2027-02-10" },
    ]);

    const cal1 = await getUnifiedCalendarData(user);
    expect(cal1.undatedHistoricalEvents.length).toBe(0);
    expect(
      cal1.items.some(
        (i) => i.entry_type === "Historical Event" && i.date === "2025-12-13"
      )
    ).toBe(true);
    expect(
      cal1.items.some(
        (i) => i.entry_type === "Historical Event" && i.date === "2026-06-14"
      )
    ).toBe(true);
    expect(
      cal1.items.some(
        (i) => i.entry_type === "Historical Event" && i.date === "2026-04-16"
      )
    ).toBe(true);
    expect(
      cal1.items.find((i) => i.source_id === task.id)?.date
    ).toBe("2027-02-10");

    await updateTask(user, task.id, { due_date: "2027-02-18" });
    const cal2 = await getUnifiedCalendarData(user);
    expect(
      cal2.items.find((i) => i.source_id === task.id)?.date
    ).toBe("2027-02-18");

    const ics = generateIcsCalendar(cal2.items);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("Calendar Linked Task");
  });

  it("isolates demo user workspaces and protects Public Verified events from deletion", async () => {
    const userA = makeDemoSession("iso-a");
    const userB = makeDemoSession("iso-b");

    await createTasksBatch(userA, [{ title: "User A Secret Task" }]);
    const tasksB = await listTasks(userB);
    expect(tasksB.some((t) => t.title === "User A Secret Task")).toBe(false);

    const events = await listEvents(userA);
    const pubEv = events.find((e) => e.data_classification === "Public Verified")!;
    await expect(deleteEvent(userA, pubEv.id)).rejects.toThrow(/cannot be deleted/i);

    // Admin can update missing details on isolated copy without affecting userB
    const editablePub = events.find(
      (e) => e.data_classification === "Public Verified" && e.actual_attendance === null
    )!;
    await updateEvent(userA, editablePub.id, { actual_attendance: 140 });
    const eventsB = await listEvents(userB);
    expect(eventsB.find((e) => e.id === editablePub.id)?.actual_attendance).toBeNull();
  });

  it("validates AI schemas and returns unavailable cleanly without GEMINI_API_KEY", async () => {
    expect(displayOrUnavailable(null)).toBe("Not publicly available");
    expect(
      taskExtractionOutputSchema.safeParse({
        summary: "1 item",
        proposed_tasks: [
          {
            title: "Arrange cables",
            description: "Bring 20 cables",
            category: "Logistics",
            priority: "Medium",
            assigned_responsibility: null,
            due_date_text: null,
            due_date_iso: null,
            deliverable: null,
            confidence_note: "Owner and date omitted in notes.",
          },
        ],
      }).success
    ).toBe(true);

    expect(
      aiTemplateGenerationOutputSchema.safeParse({
        name: "Invalid",
      }).success
    ).toBe(false);

    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const res = await generateTextWithGemini({
      systemInstruction: "test",
      prompt: "hello",
    });
    process.env.GEMINI_API_KEY = prev;
    expect(res.ok).toBe(false);
  });

  it("supports knowledge search and prevents demoting the last workspace Admin", async () => {
    const user = makeDemoSession("admin-guard");
    const kb = await searchKnowledgeRecords(user, "devcatalyst.2025@gmail.com", 5);
    expect(kb.length).toBeGreaterThan(0);

    const store = getOrCreateDemoStore(user);
    await expect(
      updateMemberRoleAndTeams(user, store.members[0].id, { role: "Team Member" })
    ).rejects.toThrow(/last active workspace Admin/i);

    const createdProj = await createProject(user, {
      name: "Campus Workshop Delivery",
      event_type: "Workshop",
      status: "Active",
    });
    const projs = await listProjects(user);
    expect(projs.some((p) => p.id === createdProj.id)).toBe(true);

    await deleteProject(user, createdProj.id);
    const projsAfterDelete = await listProjects(user);
    expect(projsAfterDelete.some((p) => p.id === createdProj.id)).toBe(false);
  });

  it("starts with zero simulated projects and supports Community Collabs CRUD", async () => {
    const user = makeDemoSession("community-collabs-check");
    expect(await listProjects(user)).toHaveLength(0);
    expect((await listCommunityCollabs(user)).records).toHaveLength(0);

    const created = await createCommunityCollab(user, {
      contact_name: "Ananya Rao",
      community_name: "Hyd Dev Circle",
      talking_to: "Workspace Admin",
      collaboration_type: "Poster share in WhatsApp community and Instagram story",
      communication_channel: "WhatsApp",
      shared_link: "https://chat.whatsapp.com/example-invite",
    });
    expect(created.email_sent_to).toBe("partnerships@devcatalyst.in");
    expect(created.progress).toBe("Not Replied");

    const updated = await updateCommunityCollab(user, created.id, {
      progress: "In Progress",
      communication_channel: "Google Doc",
      shared_link: "https://docs.google.com/document/d/example",
    });
    expect(updated.progress).toBe("In Progress");
    expect(updated.communication_channel).toBe("Google Doc");

    const listed = await listCommunityCollabs(user);
    expect(listed.records).toHaveLength(1);

    await deleteCommunityCollab(user, created.id);
    expect((await listCommunityCollabs(user)).records).toHaveLength(0);
  });
});
