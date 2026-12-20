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
  InvitationRecord,
  TeamRecord,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from "@/lib/types";

export async function getTeamOverview(session: WorkspaceSession): Promise<{
  workspace: WorkspaceRecord;
  currentMember: WorkspaceMemberRecord;
  members: WorkspaceMemberRecord[];
  teams: TeamRecord[];
  invitations: InvitationRecord[];
}> {
  const { workspace, currentMember } = await getActiveWorkspaceContext(session);

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const [membersRes, teamsRes, tmRes, invRes] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("teams")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("name", { ascending: true }),
      supabase.from("team_memberships").select("*"),
      supabase
        .from("invitations")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false }),
    ]);

    const teamsByMember = new Map<string, string[]>();
    for (const tm of (tmRes.data ?? []) as Array<{ member_id: string; team_id: string }>) {
      teamsByMember.set(tm.member_id, [...(teamsByMember.get(tm.member_id) ?? []), tm.team_id]);
    }

    const members: WorkspaceMemberRecord[] = (membersRes.data ?? []).map(
      (m: Record<string, unknown>) => ({
        id: m.id as string,
        workspace_id: m.workspace_id as string,
        user_id: (m.user_id as string) ?? null,
        role: m.role as WorkspaceRole,
        display_name: m.display_name as string,
        email: (m.email as string) ?? null,
        title: (m.title as string) ?? null,
        status: m.status as WorkspaceMemberRecord["status"],
        team_ids: teamsByMember.get(m.id as string) ?? [],
        created_at: m.created_at as string,
      })
    );

    const invitations: InvitationRecord[] = (invRes.data ?? []).map(
      (i: Record<string, unknown>) => ({
        id: i.id as string,
        workspace_id: i.workspace_id as string,
        email: i.email as string,
        role: i.role as WorkspaceRole,
        team_ids: Array.isArray(i.team_ids) ? (i.team_ids as string[]) : [],
        invited_by_name: "Workspace Admin",
        token: i.token as string,
        status: i.status as InvitationRecord["status"],
        expires_at: i.expires_at as string,
        created_at: i.created_at as string,
      })
    );

    return {
      workspace,
      currentMember,
      members,
      teams: (teamsRes.data ?? []) as TeamRecord[],
      invitations,
    };
  }

  const store = getOrCreateDemoStore(session);
  return {
    workspace: store.workspace,
    currentMember,
    members: [...store.members],
    teams: [...store.teams],
    invitations: [...store.invitations],
  };
}

export async function inviteWorkspaceMember(
  session: WorkspaceSession,
  input: { email: string; role: WorkspaceRole; team_ids: string[] }
): Promise<InvitationRecord> {
  const { workspace, role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "invite workspace members");

  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("invitations")
      .insert({
        workspace_id: workspace.id,
        email,
        role: input.role,
        team_ids: input.team_ids,
        invited_by: session.userId,
        status: "Pending",
      })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(session, {
      action_type: "member_invited",
      entity_type: "invitation",
      entity_id: data.id,
      entity_title: `${email} (${input.role})`,
    });
    return {
      ...(data as unknown as InvitationRecord),
      invited_by_name: session.fullName,
    };
  }

  const store = getOrCreateDemoStore(session);
  const inv: InvitationRecord = {
    id: crypto.randomUUID(),
    workspace_id: workspace.id,
    email,
    role: input.role,
    team_ids: input.team_ids,
    invited_by_name: session.fullName,
    token: crypto.randomUUID(),
    status: "Pending",
    expires_at: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
    created_at: now,
  };
  store.invitations.unshift(inv);
  await pushNotification(session, {
    kind: "invitation",
    title: "Invitation created",
    message: `Invited ${email} as ${input.role}.`,
    link_href: "/team",
  });
  await logActivity(session, {
    action_type: "member_invited",
    entity_type: "invitation",
    entity_id: inv.id,
    entity_title: `${email} (${input.role})`,
    data_classification: "Simulated",
  });
  return inv;
}

export async function updateMemberRoleAndTeams(
  session: WorkspaceSession,
  memberId: string,
  patch: { role?: WorkspaceRole; team_ids?: string[]; title?: string | null; status?: WorkspaceMemberRecord["status"] }
): Promise<WorkspaceMemberRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "update workspace member roles and teams");

  const overview = await getTeamOverview(session);
  const target = overview.members.find((m) => m.id === memberId);
  if (!target) throw new Error("Workspace member not found.");

  if (patch.role && patch.role !== "Admin" && target.role === "Admin") {
    const adminCount = overview.members.filter(
      (m) => m.role === "Admin" && m.status === "Active"
    ).length;
    if (adminCount <= 1) {
      throw new Error("Cannot demote the last active workspace Admin.");
    }
  }

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("workspace_members")
      .update({
        role: patch.role ?? target.role,
        title: patch.title !== undefined ? patch.title : target.title,
        status: patch.status ?? target.status,
      })
      .eq("id", memberId)
      .select("*")
      .single();
    if (error) throw error;

    if (patch.team_ids) {
      await supabase.from("team_memberships").delete().eq("member_id", memberId);
      if (patch.team_ids.length > 0) {
        await supabase.from("team_memberships").insert(
          patch.team_ids.map((team_id) => ({ team_id, member_id: memberId }))
        );
      }
    }

    return {
      ...(data as unknown as WorkspaceMemberRecord),
      team_ids: patch.team_ids ?? target.team_ids,
    };
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.members.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new Error("Workspace member not found.");
  store.members[idx] = {
    ...store.members[idx],
    role: patch.role ?? store.members[idx].role,
    team_ids: patch.team_ids ?? store.members[idx].team_ids,
    title: patch.title !== undefined ? patch.title : store.members[idx].title,
    status: patch.status ?? store.members[idx].status,
  };
  return store.members[idx];
}

export async function createTeam(
  session: WorkspaceSession,
  input: { name: string; description?: string | null }
): Promise<TeamRecord> {
  const { workspace, role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "create teams");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("teams")
      .insert({
        workspace_id: workspace.id,
        name: input.name.trim(),
        description: input.description ?? null,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as TeamRecord;
  }

  const store = getOrCreateDemoStore(session);
  const team: TeamRecord = {
    id: `team-${crypto.randomUUID().slice(0, 8)}`,
    workspace_id: workspace.id,
    name: input.name.trim(),
    description: input.description ?? null,
  };
  store.teams.push(team);
  return team;
}

export async function revokeInvitation(
  session: WorkspaceSession,
  invitationId: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "revoke invitations");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase
      .from("invitations")
      .update({ status: "Revoked" })
      .eq("id", invitationId);
    return;
  }
  const store = getOrCreateDemoStore(session);
  const inv = store.invitations.find((i) => i.id === invitationId);
  if (inv) inv.status = "Revoked";
}

export async function updateWorkspaceSettings(
  session: WorkspaceSession,
  patch: Partial<Pick<WorkspaceRecord, "name" | "timezone" | "default_sender_email" | "default_cc_email">>
): Promise<WorkspaceRecord> {
  const { workspace, role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "update workspace settings");

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("workspaces")
      .update(patch)
      .eq("id", workspace.id)
      .select("*")
      .single();
    if (error) throw error;
    return data as WorkspaceRecord;
  }

  const store = getOrCreateDemoStore(session);
  store.workspace = { ...store.workspace, ...patch };
  return store.workspace;
}
