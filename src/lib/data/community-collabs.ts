import type { WorkspaceSession } from "@/lib/auth/session";
import {
  getActiveWorkspaceContext,
  getOrCreateDemoStore,
  logActivity,
} from "@/lib/data/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CommunityCollabChannel,
  CommunityCollabProgress,
  CommunityCollabRecord,
  DataClassification,
} from "@/lib/types";

const DEFAULT_COLLAB_EMAIL = "partnerships@devcatalyst.in";

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const msg = String((error as { message?: string }).message || "").toLowerCase();
  const code = String((error as { code?: string }).code || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("could not find the table") ||
    msg.includes("relation \"public.community_collabs\" does not exist")
  );
}

function wrapSupabaseError(error: unknown): Error {
  if (isMissingTableError(error)) {
    return new Error(
      "The community_collabs table has not been created in Supabase yet. Run supabase/migrations/003_community_collabs.sql in the Supabase SQL Editor."
    );
  }
  return error instanceof Error ? error : new Error("Community collabs query failed.");
}

export async function listCommunityCollabs(
  session: WorkspaceSession
): Promise<{ records: CommunityCollabRecord[]; migrationRequired?: boolean }> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("community_collabs")
      .select("*")
      .or(`workspace_id.eq.${workspace.id},user_id.eq.${session.userId}`)
      .order("created_at", { ascending: false });
    if (error) {
      if (isMissingTableError(error)) {
        return { records: [], migrationRequired: true };
      }
      throw error;
    }
    return { records: (data ?? []) as CommunityCollabRecord[] };
  }

  return {
    records: [...getOrCreateDemoStore(session).communityCollabs],
  };
}

export async function createCommunityCollab(
  session: WorkspaceSession,
  input: {
    contact_name: string;
    community_name?: string | null;
    talking_to?: string | null;
    email_sent_to?: string | null;
    progress?: CommunityCollabProgress;
    collaboration_type?: string | null;
    communication_channel?: CommunityCollabChannel;
    shared_link?: string | null;
    notes?: string | null;
  }
): Promise<CommunityCollabRecord> {
  const { workspace } = await getActiveWorkspaceContext(session);
  const now = new Date().toISOString();
  const classification: DataClassification = session.isDemoUser
    ? "Simulated"
    : "User Provided";

  const payload = {
    contact_name: input.contact_name.trim(),
    community_name: input.community_name?.trim() || null,
    talking_to: input.talking_to?.trim() || null,
    email_sent_to: input.email_sent_to?.trim() || DEFAULT_COLLAB_EMAIL,
    progress: input.progress ?? "Not Replied",
    collaboration_type: input.collaboration_type?.trim() || "",
    communication_channel: input.communication_channel ?? "WhatsApp",
    shared_link: input.shared_link?.trim() || null,
    notes: input.notes?.trim() || null,
    data_classification: classification,
  };

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("community_collabs")
      .insert({
        workspace_id: workspace.id,
        user_id: session.userId,
        created_by: session.userId,
        ...payload,
      })
      .select("*")
      .single();
    if (error) throw wrapSupabaseError(error);

    await logActivity(session, {
      action_type: "community_collab_created",
      entity_type: "community_collab",
      entity_id: data.id,
      entity_title: payload.community_name
        ? `${payload.contact_name} (${payload.community_name})`
        : payload.contact_name,
      details: `Channel: ${payload.communication_channel} · Progress: ${payload.progress}`,
      data_classification: classification,
    });
    return data as CommunityCollabRecord;
  }

  const store = getOrCreateDemoStore(session);
  const created: CommunityCollabRecord = {
    id: crypto.randomUUID(),
    workspace_id: workspace.id,
    user_id: session.userId,
    created_by: session.userId,
    ...payload,
    created_at: now,
    updated_at: now,
  };
  store.communityCollabs.unshift(created);

  await logActivity(session, {
    action_type: "community_collab_created",
    entity_type: "community_collab",
    entity_id: created.id,
    entity_title: created.community_name
      ? `${created.contact_name} (${created.community_name})`
      : created.contact_name,
    details: `Channel: ${created.communication_channel} · Progress: ${created.progress}`,
    data_classification: classification,
  });
  return created;
}

export async function updateCommunityCollab(
  session: WorkspaceSession,
  id: string,
  patch: Partial<
    Pick<
      CommunityCollabRecord,
      | "contact_name"
      | "community_name"
      | "talking_to"
      | "email_sent_to"
      | "progress"
      | "collaboration_type"
      | "communication_channel"
      | "shared_link"
      | "notes"
    >
  >
): Promise<CommunityCollabRecord> {
  const { records, migrationRequired } = await listCommunityCollabs(session);
  if (migrationRequired) {
    throw new Error(
      "The community_collabs table has not been created in Supabase yet. Run supabase/migrations/003_community_collabs.sql in the Supabase SQL Editor."
    );
  }
  const existing = records.find((r) => r.id === id);
  if (!existing) throw new Error("Community collaboration entry not found.");

  const nextValues = {
    contact_name:
      patch.contact_name !== undefined ? patch.contact_name.trim() : existing.contact_name,
    community_name:
      patch.community_name !== undefined
        ? patch.community_name?.trim() || null
        : existing.community_name,
    talking_to:
      patch.talking_to !== undefined
        ? patch.talking_to?.trim() || null
        : existing.talking_to,
    email_sent_to:
      patch.email_sent_to !== undefined
        ? patch.email_sent_to.trim() || DEFAULT_COLLAB_EMAIL
        : existing.email_sent_to,
    progress: patch.progress ?? existing.progress,
    collaboration_type:
      patch.collaboration_type !== undefined
        ? patch.collaboration_type.trim()
        : existing.collaboration_type,
    communication_channel:
      patch.communication_channel ?? existing.communication_channel,
    shared_link:
      patch.shared_link !== undefined
        ? patch.shared_link?.trim() || null
        : existing.shared_link,
    notes:
      patch.notes !== undefined ? patch.notes?.trim() || null : existing.notes,
  };

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("community_collabs")
      .update(nextValues)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw wrapSupabaseError(error);

    await logActivity(session, {
      action_type: "community_collab_updated",
      entity_type: "community_collab",
      entity_id: id,
      entity_title: data.contact_name,
      details: patch.progress ? `Progress -> ${nextValues.progress}` : null,
      data_classification: existing.data_classification,
    });
    return data as CommunityCollabRecord;
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.communityCollabs.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Community collaboration entry not found.");
  store.communityCollabs[idx] = {
    ...store.communityCollabs[idx],
    ...nextValues,
    updated_at: new Date().toISOString(),
  };

  await logActivity(session, {
    action_type: "community_collab_updated",
    entity_type: "community_collab",
    entity_id: id,
    entity_title: store.communityCollabs[idx].contact_name,
    details: patch.progress ? `Progress -> ${nextValues.progress}` : null,
    data_classification: existing.data_classification,
  });
  return store.communityCollabs[idx];
}

export async function deleteCommunityCollab(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { records, migrationRequired } = await listCommunityCollabs(session);
  if (migrationRequired) {
    throw new Error(
      "The community_collabs table has not been created in Supabase yet. Run supabase/migrations/003_community_collabs.sql in the Supabase SQL Editor."
    );
  }
  const existing = records.find((r) => r.id === id);
  if (!existing) throw new Error("Community collaboration entry not found.");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("community_collabs").delete().eq("id", id);
    if (error) throw wrapSupabaseError(error);
  } else {
    const store = getOrCreateDemoStore(session);
    store.communityCollabs = store.communityCollabs.filter((r) => r.id !== id);
  }

  await logActivity(session, {
    action_type: "community_collab_deleted",
    entity_type: "community_collab",
    entity_id: id,
    entity_title: existing.contact_name,
    data_classification: existing.data_classification,
  });
}
