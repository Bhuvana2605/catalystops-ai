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
  OutreachApprovalHistoryItem,
  OutreachDraftVersion,
  OutreachRecord,
} from "@/lib/types";
import {
  extractDomain,
  normaliseEmail,
  normaliseOrgName,
} from "@/lib/utils";

export interface DuplicateMatch {
  id: string;
  organisation_name: string;
  point_of_contact: string | null;
  business_email: string | null;
  status: string;
  match_reason: "exact_email" | "same_org_and_contact" | "same_org_or_domain";
}

export async function listOutreachRecords(
  session: WorkspaceSession
): Promise<OutreachRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("outreach_records")
      .select("*")
      .or(`workspace_id.eq.${workspace.id},user_id.eq.${session.userId}`)
      .order("updated_at", { ascending: false });
    if (error) throw error;

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const ids = rows.map((r) => r.id as string);
    const [draftRes, histRes] = ids.length
      ? await Promise.all([
          supabase
            .from("outreach_drafts")
            .select("*")
            .in("outreach_id", ids)
            .order("version_number", { ascending: false }),
          supabase
            .from("outreach_approval_history")
            .select("*")
            .in("outreach_id", ids)
            .order("created_at", { ascending: false }),
        ])
      : [{ data: [] }, { data: [] }];

    const draftMap = new Map<string, OutreachDraftVersion[]>();
    for (const d of (draftRes.data ?? []) as OutreachDraftVersion[]) {
      draftMap.set(d.outreach_id, [...(draftMap.get(d.outreach_id) ?? []), d]);
    }
    const histMap = new Map<string, OutreachApprovalHistoryItem[]>();
    for (const h of (histRes.data ?? []) as OutreachApprovalHistoryItem[]) {
      histMap.set(h.outreach_id, [...(histMap.get(h.outreach_id) ?? []), h]);
    }

    return rows.map((r) => ({
      ...(r as unknown as OutreachRecord),
      related_label: null,
      cc_addresses: Array.isArray(r.cc_addresses) ? (r.cc_addresses as string[]) : [],
      supporting_document_links: Array.isArray(r.supporting_document_links)
        ? (r.supporting_document_links as string[])
        : [],
      drafts: draftMap.get(r.id as string) ?? [],
      history: histMap.get(r.id as string) ?? [],
    }));
  }

  return [...getOrCreateDemoStore(session).outreachRecords];
}

export async function checkOutreachDuplicates(
  session: WorkspaceSession,
  params: {
    organisation_name: string;
    organisation_website?: string | null;
    business_email?: string | null;
    point_of_contact?: string | null;
    excludeId?: string;
  }
): Promise<DuplicateMatch[]> {
  const existing = await listOutreachRecords(session);
  const targetNormName = normaliseOrgName(params.organisation_name);
  const targetDomain = extractDomain(params.organisation_website);
  const targetEmail = normaliseEmail(params.business_email);
  const targetContact = (params.point_of_contact || "").trim().toLowerCase();

  const matches: DuplicateMatch[] = [];

  for (const rec of existing) {
    if (params.excludeId && rec.id === params.excludeId) continue;

    const recEmail = normaliseEmail(rec.business_email || rec.recipient_email);
    const recNormName = normaliseOrgName(rec.organisation_name);
    const recDomain = extractDomain(rec.organisation_website);
    const recContact = (rec.point_of_contact || "").trim().toLowerCase();

    if (targetEmail && recEmail && targetEmail === recEmail) {
      matches.push({
        id: rec.id,
        organisation_name: rec.organisation_name,
        point_of_contact: rec.point_of_contact,
        business_email: rec.business_email,
        status: rec.status,
        match_reason: "exact_email",
      });
      continue;
    }

    const orgMatched =
      (targetNormName && recNormName && targetNormName === recNormName) ||
      (targetDomain && recDomain && targetDomain === recDomain);

    if (orgMatched) {
      const sameContact = Boolean(
        targetContact && recContact && targetContact === recContact
      );
      matches.push({
        id: rec.id,
        organisation_name: rec.organisation_name,
        point_of_contact: rec.point_of_contact,
        business_email: rec.business_email,
        status: rec.status,
        match_reason: sameContact ? "same_org_and_contact" : "same_org_or_domain",
      });
    }
  }

  return matches;
}

export async function createOutreachRecord(
  session: WorkspaceSession,
  input: Partial<OutreachRecord> & {
    organisation_name: string;
    outreach_purpose: string;
  }
): Promise<OutreachRecord> {
  const { workspace } = await getActiveWorkspaceContext(session);
  const now = new Date().toISOString();
  const classification: DataClassification = session.isDemoUser
    ? "Simulated"
    : "User Provided";

  const status = input.status ?? "Opportunity Added";
  const approvalStatus =
    status === "Awaiting Approval" ? "Pending Review" : input.approval_status ?? "Draft";

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const normOrg = normaliseOrgName(input.organisation_name);
    const normDomain = extractDomain(input.organisation_website);

    const { data: orgRow } = await supabase
      .from("outreach_organisations")
      .insert({
        workspace_id: workspace.id,
        name: input.organisation_name,
        normalised_name: normOrg,
        website_url: input.organisation_website ?? null,
        normalised_domain: normDomain,
        industry: input.industry ?? null,
        data_classification: classification,
        created_by: session.userId,
      })
      .select("id")
      .single();

    let contactId: string | null = null;
    if (orgRow && (input.point_of_contact || input.business_email)) {
      const { data: cRow } = await supabase
        .from("outreach_contacts")
        .insert({
          organisation_id: orgRow.id,
          workspace_id: workspace.id,
          full_name: input.point_of_contact || "Primary Contact",
          designation: input.contact_designation ?? null,
          business_email: input.business_email ?? null,
          normalised_email: normaliseEmail(input.business_email),
          profile_url: input.public_profile_url ?? null,
          contact_source_url: input.contact_source_url ?? null,
        })
        .select("id")
        .single();
      contactId = cRow?.id ?? null;
    }

    const { data, error } = await supabase
      .from("outreach_records")
      .insert({
        workspace_id: workspace.id,
        user_id: session.userId,
        organisation_id: orgRow?.id ?? null,
        contact_id: contactId,
        organisation_name: input.organisation_name,
        organisation_website: input.organisation_website ?? null,
        industry: input.industry ?? null,
        public_profile_url: input.public_profile_url ?? null,
        point_of_contact: input.point_of_contact ?? null,
        contact_designation: input.contact_designation ?? null,
        business_email: input.business_email ?? null,
        contact_source_url: input.contact_source_url ?? null,
        outreach_purpose: input.outreach_purpose,
        related_event_id: input.related_event_id ?? null,
        related_project_id: input.related_project_id ?? null,
        collaboration_details: input.collaboration_details ?? null,
        added_by_id: session.userId,
        added_by_name: input.added_by_name || session.fullName,
        drafted_by_name: input.drafted_by_name ?? session.fullName,
        assigned_sender_name: input.assigned_sender_name ?? null,
        sender_email_account:
          input.sender_email_account ?? workspace.default_sender_email,
        recipient_email: input.recipient_email ?? input.business_email ?? null,
        cc_addresses: input.cc_addresses ?? [workspace.default_cc_email],
        email_subject: input.email_subject ?? "",
        email_body: input.email_body ?? "",
        supporting_document_links: input.supporting_document_links ?? [],
        approval_status: approvalStatus,
        next_follow_up_date: input.next_follow_up_date ?? null,
        status,
        outcome: input.outcome ?? "Open",
        internal_notes: input.internal_notes ?? null,
        data_classification: classification,
      })
      .select("*")
      .single();
    if (error) throw error;

    await supabase.from("outreach_approval_history").insert({
      outreach_id: data.id,
      action: "created",
      actor_name: session.fullName,
      comments: "Opportunity created.",
      previous_status: null,
      new_status: status,
    });

    await logActivity(session, {
      action_type: "outreach_created",
      entity_type: "outreach",
      entity_id: data.id,
      entity_title: data.organisation_name,
      data_classification: classification,
    });

    return {
      ...(data as unknown as OutreachRecord),
      related_label: input.related_label ?? null,
      drafts: [],
      history: [],
    };
  }

  const store = getOrCreateDemoStore(session);
  const id = crypto.randomUUID();
  const created: OutreachRecord = {
    id,
    workspace_id: workspace.id,
    organisation_name: input.organisation_name,
    organisation_website: input.organisation_website ?? null,
    industry: input.industry ?? null,
    public_profile_url: input.public_profile_url ?? null,
    point_of_contact: input.point_of_contact ?? null,
    contact_designation: input.contact_designation ?? null,
    business_email: input.business_email ?? null,
    contact_source_url: input.contact_source_url ?? null,
    outreach_purpose: input.outreach_purpose,
    related_event_id: input.related_event_id ?? null,
    related_project_id: input.related_project_id ?? null,
    related_label: input.related_label ?? null,
    collaboration_details: input.collaboration_details ?? null,
    added_by_name: input.added_by_name || session.fullName,
    date_added: now.slice(0, 10),
    drafted_by_name: input.drafted_by_name ?? session.fullName,
    assigned_sender_name: input.assigned_sender_name ?? null,
    sender_email_account:
      input.sender_email_account ?? workspace.default_sender_email,
    recipient_email: input.recipient_email ?? input.business_email ?? null,
    cc_addresses: input.cc_addresses ?? [workspace.default_cc_email],
    email_subject: input.email_subject ?? "",
    email_body: input.email_body ?? "",
    supporting_document_links: input.supporting_document_links ?? [],
    admin_reviewer_name: null,
    approval_status: approvalStatus,
    approval_comments: null,
    approved_date: null,
    actual_sent_date: null,
    actual_sender_name: null,
    next_follow_up_date: input.next_follow_up_date ?? null,
    last_response_date: null,
    response_summary: null,
    status,
    outcome: input.outcome ?? "Open",
    internal_notes: input.internal_notes ?? null,
    drafts: [],
    history: [
      {
        id: crypto.randomUUID(),
        outreach_id: id,
        action: "created",
        actor_name: session.fullName,
        comments: "Opportunity created.",
        previous_status: null,
        new_status: status,
        created_at: now,
      },
    ],
    data_classification: classification,
    created_at: now,
    updated_at: now,
  };

  store.outreachRecords.unshift(created);
  await logActivity(session, {
    action_type: "outreach_created",
    entity_type: "outreach",
    entity_id: id,
    entity_title: created.organisation_name,
    data_classification: classification,
  });
  return created;
}

export async function updateOutreachRecord(
  session: WorkspaceSession,
  id: string,
  patch: Partial<OutreachRecord> & {
    action?: "save_draft" | "submit_for_approval" | "approve" | "request_changes" | "record_sent" | "update_outcome";
    is_ai_draft?: boolean;
  }
): Promise<OutreachRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  const all = await listOutreachRecords(session);
  const existing = all.find((r) => r.id === id);
  if (!existing) throw new Error("Outreach record not found.");

  const now = new Date().toISOString();
  let nextStatus = patch.status ?? existing.status;
  let nextApproval = patch.approval_status ?? existing.approval_status;
  const nextOutcome = patch.outcome ?? existing.outcome;
  let approvedDate = existing.approved_date;
  let adminReviewer = existing.admin_reviewer_name;
  let actualSentDate = patch.actual_sent_date !== undefined ? patch.actual_sent_date : existing.actual_sent_date;
  let actualSenderName = patch.actual_sender_name !== undefined ? patch.actual_sender_name : existing.actual_sender_name;
  let historyAction = "updated";
  let historyComment = patch.approval_comments ?? null;

  if (patch.action === "submit_for_approval") {
    nextStatus = "Awaiting Approval";
    nextApproval = "Pending Review";
    historyAction = "submitted_for_approval";
    historyComment = "Draft submitted for Admin review.";
    await pushNotification(session, {
      kind: "outreach_review",
      title: "Outreach draft awaiting approval",
      message: `${existing.organisation_name} draft submitted by ${session.fullName}.`,
      link_href: "/outreach",
    });
  } else if (patch.action === "approve") {
    assertRole(role, ["Admin"], "approve outreach drafts");
    nextStatus = "Approved";
    nextApproval = "Approved";
    approvedDate = now;
    adminReviewer = session.fullName;
    historyAction = "approved";
    historyComment = patch.approval_comments || "Draft approved by Admin. Ready for manual send.";
    // Never automatically mark as Sent upon approval!
  } else if (patch.action === "request_changes") {
    assertRole(role, ["Admin"], "request changes on outreach drafts");
    nextStatus = "Changes Requested";
    nextApproval = "Changes Requested";
    adminReviewer = session.fullName;
    historyAction = "changes_requested";
    historyComment = patch.approval_comments || "Changes requested by Admin.";
  } else if (patch.action === "record_sent") {
    if (existing.approval_status !== "Approved" && role !== "Admin") {
      throw new Error(
        "Outreach draft must be Approved by an Admin before recording as Sent."
      );
    }
    nextStatus = "Sent";
    actualSentDate = patch.actual_sent_date || now;
    actualSenderName = patch.actual_sender_name || existing.assigned_sender_name || session.fullName;
    historyAction = "marked_sent";
    historyComment = `Manually recorded as sent by ${actualSenderName}.`;
  }

  // Save draft version whenever subject/body changes
  const subjectChanged =
    patch.email_subject !== undefined && patch.email_subject !== existing.email_subject;
  const bodyChanged =
    patch.email_body !== undefined && patch.email_body !== existing.email_body;

  const newDraft: OutreachDraftVersion | null =
    subjectChanged || bodyChanged || patch.action === "save_draft"
      ? {
          id: crypto.randomUUID(),
          outreach_id: id,
          version_number: (existing.drafts[0]?.version_number ?? 0) + 1,
          subject: patch.email_subject ?? existing.email_subject,
          body: patch.email_body ?? existing.email_body,
          cc_addresses: patch.cc_addresses ?? existing.cc_addresses,
          drafted_by: session.fullName,
          is_ai_generated: Boolean(patch.is_ai_draft),
          created_at: now,
        }
      : null;

  const historyEntry: OutreachApprovalHistoryItem = {
    id: crypto.randomUUID(),
    outreach_id: id,
    action: historyAction,
    actor_name: session.fullName,
    comments: historyComment,
    previous_status: existing.status,
    new_status: nextStatus,
    created_at: now,
  };

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("outreach_records")
      .update({
        organisation_name: patch.organisation_name ?? existing.organisation_name,
        organisation_website:
          patch.organisation_website !== undefined
            ? patch.organisation_website
            : existing.organisation_website,
        industry: patch.industry !== undefined ? patch.industry : existing.industry,
        public_profile_url:
          patch.public_profile_url !== undefined
            ? patch.public_profile_url
            : existing.public_profile_url,
        point_of_contact:
          patch.point_of_contact !== undefined
            ? patch.point_of_contact
            : existing.point_of_contact,
        contact_designation:
          patch.contact_designation !== undefined
            ? patch.contact_designation
            : existing.contact_designation,
        business_email:
          patch.business_email !== undefined
            ? patch.business_email
            : existing.business_email,
        contact_source_url:
          patch.contact_source_url !== undefined
            ? patch.contact_source_url
            : existing.contact_source_url,
        outreach_purpose: patch.outreach_purpose ?? existing.outreach_purpose,
        related_event_id:
          patch.related_event_id !== undefined
            ? patch.related_event_id
            : existing.related_event_id,
        related_project_id:
          patch.related_project_id !== undefined
            ? patch.related_project_id
            : existing.related_project_id,
        collaboration_details:
          patch.collaboration_details !== undefined
            ? patch.collaboration_details
            : existing.collaboration_details,
        drafted_by_name:
          patch.drafted_by_name !== undefined
            ? patch.drafted_by_name
            : existing.drafted_by_name,
        assigned_sender_name:
          patch.assigned_sender_name !== undefined
            ? patch.assigned_sender_name
            : existing.assigned_sender_name,
        sender_email_account:
          patch.sender_email_account !== undefined
            ? patch.sender_email_account
            : existing.sender_email_account,
        recipient_email:
          patch.recipient_email !== undefined
            ? patch.recipient_email
            : existing.recipient_email,
        cc_addresses: patch.cc_addresses ?? existing.cc_addresses,
        email_subject: patch.email_subject ?? existing.email_subject,
        email_body: patch.email_body ?? existing.email_body,
        supporting_document_links:
          patch.supporting_document_links ?? existing.supporting_document_links,
        admin_reviewer_name: adminReviewer,
        approval_status: nextApproval,
        approval_comments:
          patch.approval_comments !== undefined
            ? patch.approval_comments
            : existing.approval_comments,
        approved_date: approvedDate,
        actual_sent_date: actualSentDate,
        actual_sender_name: actualSenderName,
        next_follow_up_date:
          patch.next_follow_up_date !== undefined
            ? patch.next_follow_up_date
            : existing.next_follow_up_date,
        last_response_date:
          patch.last_response_date !== undefined
            ? patch.last_response_date
            : existing.last_response_date,
        response_summary:
          patch.response_summary !== undefined
            ? patch.response_summary
            : existing.response_summary,
        status: nextStatus,
        outcome: nextOutcome,
        internal_notes:
          patch.internal_notes !== undefined
            ? patch.internal_notes
            : existing.internal_notes,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;

    if (newDraft) {
      await supabase.from("outreach_drafts").insert({
        outreach_id: id,
        version_number: newDraft.version_number,
        subject: newDraft.subject,
        body: newDraft.body,
        cc_addresses: newDraft.cc_addresses,
        drafted_by: newDraft.drafted_by,
        is_ai_generated: newDraft.is_ai_generated,
      });
    }

    await supabase.from("outreach_approval_history").insert({
      outreach_id: id,
      action: historyEntry.action,
      actor_name: historyEntry.actor_name,
      comments: historyEntry.comments,
      previous_status: historyEntry.previous_status,
      new_status: historyEntry.new_status,
    });

    await logActivity(session, {
      action_type: `outreach_${historyAction}`,
      entity_type: "outreach",
      entity_id: id,
      entity_title: data.organisation_name,
      details: `Status -> ${nextStatus}`,
      data_classification: existing.data_classification,
    });

    return {
      ...(data as unknown as OutreachRecord),
      drafts: newDraft ? [newDraft, ...existing.drafts] : existing.drafts,
      history: [historyEntry, ...existing.history],
    };
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.outreachRecords.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Outreach record not found.");

  store.outreachRecords[idx] = {
    ...existing,
    ...patch,
    id,
    status: nextStatus,
    approval_status: nextApproval,
    outcome: nextOutcome,
    approved_date: approvedDate,
    admin_reviewer_name: adminReviewer,
    actual_sent_date: actualSentDate,
    actual_sender_name: actualSenderName,
    drafts: newDraft ? [newDraft, ...existing.drafts] : existing.drafts,
    history: [historyEntry, ...existing.history],
    updated_at: now,
  };

  await logActivity(session, {
    action_type: `outreach_${historyAction}`,
    entity_type: "outreach",
    entity_id: id,
    entity_title: store.outreachRecords[idx].organisation_name,
    details: `Status -> ${nextStatus}`,
    data_classification: existing.data_classification,
  });
  return store.outreachRecords[idx];
}

export async function deleteOutreachRecord(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin", "Project Lead"], "delete outreach records");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase.from("outreach_records").delete().eq("id", id);
  } else {
    const store = getOrCreateDemoStore(session);
    store.outreachRecords = store.outreachRecords.filter((r) => r.id !== id);
  }
}
