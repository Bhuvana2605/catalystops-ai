"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, MailPlus, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import type {
  InvitationRecord,
  TeamRecord,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from "@/lib/types";
import { formatShortDate, getStatusBadgeClass } from "@/lib/utils";

interface TeamPayload {
  workspace: WorkspaceRecord;
  currentMember: WorkspaceMemberRecord;
  members: WorkspaceMemberRecord[];
  teams: TeamRecord[];
  invitations: InvitationRecord[];
}

export function TeamClient() {
  const { toast } = useApp();
  const [data, setData] = useState<TeamPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>("Team Member");
  const [inviteTeamIds, setInviteTeamIds] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);

  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamDesc, setNewTeamDesc] = useState("");

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team");
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const isAdmin = data?.currentMember.role === "Admin";

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
          team_ids: inviteTeamIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Invite failed", description: json.error, variant: "error" });
        return;
      }
      toast({ title: `Invitation sent to ${inviteEmail}`, variant: "success" });
      setInviteEmail("");
      setInviteTeamIds([]);
      loadTeam();
    } finally {
      setInviting(false);
    }
  };

  const handleMemberUpdate = async (
    memberId: string,
    patch: { role?: WorkspaceRole; team_ids?: string[] }
  ) => {
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, ...patch }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Update failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Member permissions updated", variant: "success" });
    loadTeam();
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_team",
        name: newTeamName,
        description: newTeamDesc || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Create team failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: `Team "${json.team.name}" created`, variant: "success" });
    setNewTeamName("");
    setNewTeamDesc("");
    loadTeam();
  };

  const handleRevokeInvite = async (invitationId: string) => {
    const res = await fetch(`/api/team?invitationId=${encodeURIComponent(invitationId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast({ title: "Invitation revoked", variant: "info" });
      loadTeam();
    }
  };

  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      {/* Role Permissions Summary */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">
              Workspace: {data.workspace.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              Your active role: <strong>{data.currentMember.role}</strong> · Server & RLS permissions enforced
            </p>
          </div>
          {!isAdmin && (
            <Badge className="border-border bg-muted text-muted-foreground">
              <Lock className="h-3 w-3" /> Admin required for member & role management
            </Badge>
          )}
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-[8px] border border-border p-3">
            <p className="font-semibold text-foreground">Admin</p>
            <p className="mt-1 text-muted-foreground">
              Manage workspace members, all projects & tasks, review outreach drafts, manage shared templates, edit historical event records, and manage workspace settings.
            </p>
          </div>
          <div className="rounded-[8px] border border-border p-3">
            <p className="font-semibold text-foreground">Project Lead</p>
            <p className="mt-1 text-muted-foreground">
              Manage assigned projects, assign tasks to members, monitor progress, apply templates, and review project deliverables.
            </p>
          </div>
          <div className="rounded-[8px] border border-border p-3">
            <p className="font-semibold text-foreground">Team Member</p>
            <p className="mt-1 text-muted-foreground">
              View authorised projects, manage assigned tasks, add comments & deliverables, submit outreach drafts, use shared templates, and create private templates.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Members Directory & Multi-Team Assignment */}
      <Card>
        <CardHeader>
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">
            <Users className="h-4 w-4" /> Workspace Members ({data.members.length})
          </h2>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-[8px] border border-border">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Member</th>
                  <th className="px-3.5 py-2.5">Role</th>
                  <th className="px-3.5 py-2.5">Assigned Teams (Multi-Team)</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-foreground">{m.display_name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.email || "No email"}
                        {m.title ? ` · ${m.title}` : ""}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Select
                        disabled={!isAdmin}
                        value={m.role}
                        onChange={(e) =>
                          handleMemberUpdate(m.id, {
                            role: e.target.value as WorkspaceRole,
                          })
                        }
                        className="w-36 py-1 text-xs"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Project Lead">Project Lead</option>
                        <option value="Team Member">Team Member</option>
                      </Select>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {data.teams.map((tm) => {
                          const active = m.team_ids.includes(tm.id);
                          return (
                            <button
                              key={tm.id}
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => {
                                const nextTeams = active
                                  ? m.team_ids.filter((id) => id !== tm.id)
                                  : [...m.team_ids, tm.id];
                                handleMemberUpdate(m.id, { team_ids: nextTeams });
                              }}
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                active
                                  ? "border-[#795548] bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {tm.name}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge className={getStatusBadgeClass(m.status)}>{m.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Email Invitations & Configurable Teams */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <MailPlus className="h-4 w-4" /> Email Invitations
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            {isAdmin && (
              <form onSubmit={handleInvite} className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="member@example.org"
                    className="sm:col-span-2"
                  />
                  <Select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                  >
                    <option value="Team Member">Team Member</option>
                    <option value="Project Lead">Project Lead</option>
                    <option value="Admin">Admin</option>
                  </Select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.teams.map((tm) => {
                    const selected = inviteTeamIds.includes(tm.id);
                    return (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() =>
                          setInviteTeamIds((prev) =>
                            selected ? prev.filter((id) => id !== tm.id) : [...prev, tm.id]
                          )
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                          selected
                            ? "border-[#795548] bg-[#382820] text-[#FFFCF6]"
                            : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        {tm.name}
                      </button>
                    );
                  })}
                </div>
                <Button type="submit" size="sm" disabled={inviting}>
                  {inviting ? "Sending..." : "Send Invitation"}
                </Button>
              </form>
            )}

            <div className="space-y-2">
              {data.invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-[8px] border border-border p-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold">{inv.email}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {inv.role} · Expires {formatShortDate(inv.expires_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={getStatusBadgeClass(inv.status)}>{inv.status}</Badge>
                    {isAdmin && inv.status === "Pending" && (
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="text-muted-foreground hover:text-[#93000A]"
                        aria-label="Revoke invitation"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <ShieldCheck className="h-4 w-4" /> Configurable Teams
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {data.teams.map((tm) => (
                <div key={tm.id} className="rounded-[8px] border border-border p-2.5 text-xs">
                  <p className="font-semibold">{tm.name}</p>
                  {tm.description && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{tm.description}</p>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <form onSubmit={handleCreateTeam} className="flex flex-wrap gap-2">
                <Input
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="New team name"
                  className="flex-1"
                />
                <Input
                  value={newTeamDesc}
                  onChange={(e) => setNewTeamDesc(e.target.value)}
                  placeholder="Focus (optional)"
                  className="flex-1"
                />
                <Button type="submit" size="sm" variant="outline">
                  <Plus className="h-3.5 w-3.5" /> Add Team
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
