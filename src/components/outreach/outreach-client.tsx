"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Columns3,
  Plus,
  Search,
  Table2,
} from "lucide-react";
import { OutreachDetailDrawer } from "@/components/outreach/outreach-drawer";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ClassificationBadge,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import {
  OUTREACH_STATUSES,
  type EventRecord,
  type OutreachRecord,
  type PartnerRecord,
  type ProjectRecord,
  type WorkspaceMemberRecord,
  type WorkspaceRole,
} from "@/lib/types";
import { formatShortDate, getStatusBadgeClass } from "@/lib/utils";

interface DuplicateMatch {
  id: string;
  organisation_name: string;
  point_of_contact: string | null;
  business_email: string | null;
  status: string;
  match_reason: string;
}

export function OutreachClient({
  userRole = "Admin",
  currentUserName = "Workspace Member",
  defaultSenderEmail = "partnerships@devcatalyst.in",
  defaultCcEmail = "devcatalyst.2025@gmail.com",
}: {
  userRole?: WorkspaceRole;
  currentUserName?: string;
  defaultSenderEmail?: string;
  defaultCcEmail?: string;
}) {
  const { toast } = useApp();
  const [records, setRecords] = useState<OutreachRecord[]>([]);
  const [publicCollaborators, setPublicCollaborators] = useState<PartnerRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"table" | "pipeline">("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [form, setForm] = useState({
    organisation_name: "",
    organisation_website: "",
    industry: "",
    point_of_contact: "",
    contact_designation: "",
    business_email: "",
    public_profile_url: "",
    contact_source_url: "",
    outreach_purpose: "",
    related_event_id: "",
    related_project_id: "",
    collaboration_details: "",
    assigned_sender_name: "",
    next_follow_up_date: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [outRes, ptrRes, evtRes, projRes, teamRes] = await Promise.all([
        fetch("/api/outreach"),
        fetch("/api/partners"),
        fetch("/api/events"),
        fetch("/api/projects"),
        fetch("/api/team"),
      ]);
      const [outJ, ptrJ, evtJ, projJ, teamJ] = await Promise.all([
        outRes.json(),
        ptrRes.json(),
        evtRes.json(),
        projRes.json(),
        teamRes.json(),
      ]);
      setRecords(outJ.records ?? []);
      setPublicCollaborators(
        (ptrJ.partners ?? []).filter(
          (p: PartnerRecord) => p.data_classification === "Public Verified"
        )
      );
      setEvents(evtJ.events ?? []);
      setProjects(projJ.projects ?? []);
      setMembers(teamJ.members ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live duplicate check while entering organisation / website / email
  useEffect(() => {
    if (!showCreate || !form.organisation_name.trim()) {
      setDuplicateMatches([]);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch("/api/outreach/duplicates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organisation_name: form.organisation_name,
          organisation_website: form.organisation_website,
          business_email: form.business_email,
          point_of_contact: form.point_of_contact,
        }),
      });
      const json = await res.json();
      setDuplicateMatches(json.duplicates ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [
    showCreate,
    form.organisation_name,
    form.organisation_website,
    form.business_email,
    form.point_of_contact,
  ]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/outreach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        organisation_website: form.organisation_website || null,
        industry: form.industry || null,
        point_of_contact: form.point_of_contact || null,
        contact_designation: form.contact_designation || null,
        business_email: form.business_email || null,
        public_profile_url: form.public_profile_url || null,
        contact_source_url: form.contact_source_url || null,
        related_event_id: form.related_event_id || null,
        related_project_id: form.related_project_id || null,
        collaboration_details: form.collaboration_details || null,
        assigned_sender_name: form.assigned_sender_name || null,
        next_follow_up_date: form.next_follow_up_date || null,
        confirmDuplicateOverride: confirmDuplicate,
      }),
    });
    const json = await res.json();
    if (res.status === 409) {
      setDuplicateMatches(json.duplicates ?? []);
      toast({
        title: "Potential duplicate detected",
        description: "Review the warning below and tick confirmation if adding a distinct contact.",
        variant: "info",
      });
      return;
    }
    if (!res.ok) {
      toast({ title: "Create failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Outreach opportunity added", variant: "success" });
    setShowCreate(false);
    setConfirmDuplicate(false);
    setDuplicateMatches([]);
    setForm({
      organisation_name: "",
      organisation_website: "",
      industry: "",
      point_of_contact: "",
      contact_designation: "",
      business_email: "",
      public_profile_url: "",
      contact_source_url: "",
      outreach_purpose: "",
      related_event_id: "",
      related_project_id: "",
      collaboration_details: "",
      assigned_sender_name: "",
      next_follow_up_date: "",
    });
    loadAll();
  };

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        r.organisation_name.toLowerCase().includes(q) ||
        (r.point_of_contact || "").toLowerCase().includes(q) ||
        (r.outreach_purpose || "").toLowerCase().includes(q) ||
        (r.business_email || "").toLowerCase().includes(q);
      const matchStatus = statusFilter === "ALL" || r.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [records, search, statusFilter]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? null,
    [records, selectedId]
  );

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search org, contact, email, purpose..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            <option value="ALL">All Statuses</option>
            {OUTREACH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[8px] border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                viewMode === "table"
                  ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                  : "text-muted-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("pipeline")}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                viewMode === "pipeline"
                  ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                  : "text-muted-foreground"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" /> Pipeline
            </button>
          </div>
          <Button type="button" size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-3.5 w-3.5" /> Add Opportunity
          </Button>
        </div>
      </div>

      {/* Add Opportunity Form with Duplicate Detection */}
      {showCreate && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">
              Add Partnership / Outreach Opportunity
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            {duplicateMatches.length > 0 && (
              <div className="rounded-[8px] border border-[#DDB6A5] bg-[#F6E5DE] p-3 text-xs text-[#5C2A1E]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4" />
                  Potential duplicate organisation or contact found:
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {duplicateMatches.map((d) => (
                    <li key={d.id}>
                      {d.organisation_name} — {d.point_of_contact || "No contact"} (
                      {d.business_email || "No email"}) · Status: {d.status} [
                      {d.match_reason.replace(/_/g, " ")}]
                    </li>
                  ))}
                </ul>
                <label className="mt-2 flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={confirmDuplicate}
                    onChange={(e) => setConfirmDuplicate(e.target.checked)}
                  />
                  Confirm this is a distinct contact or intentional new outreach record
                </label>
              </div>
            )}

            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Organisation Name *</label>
                <Input
                  required
                  value={form.organisation_name}
                  onChange={(e) =>
                    setForm({ ...form, organisation_name: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Website URL</label>
                <Input
                  value={form.organisation_website}
                  onChange={(e) =>
                    setForm({ ...form, organisation_website: e.target.value })
                  }
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Industry / Category</label>
                <Input
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Point of Contact</label>
                <Input
                  value={form.point_of_contact}
                  onChange={(e) =>
                    setForm({ ...form, point_of_contact: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Contact Designation</label>
                <Input
                  value={form.contact_designation}
                  onChange={(e) =>
                    setForm({ ...form, contact_designation: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Business Email</label>
                <Input
                  type="email"
                  value={form.business_email}
                  onChange={(e) => setForm({ ...form, business_email: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Outreach Purpose *</label>
                <Input
                  required
                  value={form.outreach_purpose}
                  onChange={(e) =>
                    setForm({ ...form, outreach_purpose: e.target.value })
                  }
                  placeholder="e.g. Sponsorship / Speaker / Workshop"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Related Event</label>
                <Select
                  value={form.related_event_id}
                  onChange={(e) =>
                    setForm({ ...form, related_event_id: e.target.value })
                  }
                >
                  <option value="">None</option>
                  {events
                    .filter((e) => !e.is_community_folder)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Related Project</label>
                <Select
                  value={form.related_project_id}
                  onChange={(e) =>
                    setForm({ ...form, related_project_id: e.target.value })
                  }
                >
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Assigned Sender</label>
                <Select
                  value={form.assigned_sender_name}
                  onChange={(e) =>
                    setForm({ ...form, assigned_sender_name: e.target.value })
                  }
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.display_name}>
                      {m.display_name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Next Follow-up Date</label>
                <Input
                  type="date"
                  value={form.next_follow_up_date}
                  onChange={(e) =>
                    setForm({ ...form, next_follow_up_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Contact Source URL</label>
                <Input
                  value={form.contact_source_url}
                  onChange={(e) =>
                    setForm({ ...form, contact_source_url: e.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium">
                  Potential Collaboration Details
                </label>
                <Textarea
                  rows={2}
                  value={form.collaboration_details}
                  onChange={(e) =>
                    setForm({ ...form, collaboration_details: e.target.value })
                  }
                />
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" size="sm">
                  Save Opportunity
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowCreate(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Table or Pipeline View */}
      <Card>
        <CardHeader>
          <h2 className="text-[16px] font-semibold">
            Outreach Opportunities & Approval Pipeline ({filtered.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Click any row or card to draft emails with AI, submit for Admin review, or record sent dates
          </p>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              title="No outreach opportunities found"
              description="Add a partnership opportunity to start drafting and reviewing outreach."
            />
          ) : viewMode === "table" ? (
            <div className="overflow-x-auto rounded-[8px] border border-border">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Organisation & Contact</th>
                    <th className="px-3.5 py-2.5">Purpose</th>
                    <th className="px-3.5 py-2.5">Added / Sender</th>
                    <th className="px-3.5 py-2.5">Approval</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5">Outcome</th>
                    <th className="px-3.5 py-2.5">Follow-up / Sent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className="cursor-pointer hover:bg-muted/30"
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-foreground">
                          {r.organisation_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {r.point_of_contact || "No contact"}
                          {r.business_email ? ` · ${r.business_email}` : ""}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs">{r.outreach_purpose}</td>
                      <td className="px-3.5 py-2.5 text-xs">
                        <p>Added: {r.added_by_name || "—"}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Sender: {r.assigned_sender_name || "Unassigned"}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge className={getStatusBadgeClass(r.approval_status)}>
                          {r.approval_status}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge className={getStatusBadgeClass(r.status)}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge className={getStatusBadgeClass(r.outcome)}>
                          {r.outcome}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs tabular-nums text-muted-foreground">
                        {r.actual_sent_date
                          ? `Sent ${formatShortDate(r.actual_sent_date)}`
                          : r.next_follow_up_date
                          ? `Due ${formatShortDate(r.next_follow_up_date)}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {OUTREACH_STATUSES.map((st) => {
                const col = filtered.filter((r) => r.status === st);
                return (
                  <div
                    key={st}
                    className="flex min-h-[300px] w-60 shrink-0 flex-col rounded-[10px] border border-border bg-background/60 p-3"
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <Badge className={getStatusBadgeClass(st)}>{st}</Badge>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {col.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {col.map((r) => (
                        <div
                          key={r.id}
                          onClick={() => setSelectedId(r.id)}
                          className="cursor-pointer rounded-[8px] border border-border bg-card p-3 hover:border-[#795548]"
                        >
                          <p className="text-xs font-semibold text-foreground">
                            {r.organisation_name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {r.point_of_contact || "No contact"}
                          </p>
                          <p className="mt-1 text-[11px]">{r.outreach_purpose}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Publicly Documented DevCatalyst Collaborators Reference */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold">
              Publicly Documented DevCatalyst Collaborators ({publicCollaborators.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Read-only verified reference list from devcatalyst.in (separated from internal outreach drafts)
            </p>
          </div>
          <ClassificationBadge classification="Public Verified" />
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {publicCollaborators.map((p) => (
            <Badge key={p.id} className="border-border bg-background px-3 py-1 text-xs">
              {p.organisation_name} ·{" "}
              <span className="text-muted-foreground">{p.relationship_type}</span>
            </Badge>
          ))}
        </CardContent>
      </Card>

      {selectedRecord && (
        <OutreachDetailDrawer
          record={selectedRecord}
          members={members}
          userRole={userRole}
          currentUserName={currentUserName}
          defaultSenderEmail={defaultSenderEmail}
          defaultCcEmail={defaultCcEmail}
          onClose={() => setSelectedId(null)}
          onUpdated={loadAll}
        />
      )}
    </div>
  );
}
