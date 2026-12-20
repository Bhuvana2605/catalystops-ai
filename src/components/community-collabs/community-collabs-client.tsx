"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Handshake,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import {
  COMMUNITY_COLLAB_CHANNELS,
  COMMUNITY_COLLAB_PROGRESSES,
  type CommunityCollabChannel,
  type CommunityCollabProgress,
  type CommunityCollabRecord,
  type WorkspaceMemberRecord,
} from "@/lib/types";
import { formatShortDate, getStatusBadgeClass } from "@/lib/utils";

function normalizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function csvEscape(value: string | null | undefined): string {
  const s = value ?? "";
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface CollabFormState {
  contact_name: string;
  community_name: string;
  talking_to: string;
  email_sent_to: string;
  progress: CommunityCollabProgress;
  collaboration_type: string;
  communication_channel: CommunityCollabChannel;
  shared_link: string;
  notes: string;
}

export function CommunityCollabsClient({
  defaultEmail = "partnerships@devcatalyst.in",
  currentUserName = "Workspace Member",
}: {
  defaultEmail?: string;
  currentUserName?: string;
}) {
  const { toast, confirm } = useApp();
  const formRef = useRef<HTMLDivElement>(null);

  const [records, setRecords] = useState<CommunityCollabRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);

  const [search, setSearch] = useState("");
  const [progressFilter, setProgressFilter] = useState("ALL");
  const [channelFilter, setChannelFilter] = useState("ALL");

  const emptyForm = useCallback(
    (): CollabFormState => ({
      contact_name: "",
      community_name: "",
      talking_to: currentUserName,
      email_sent_to: defaultEmail,
      progress: "Not Replied",
      collaboration_type: "",
      communication_channel: "WhatsApp",
      shared_link: "",
      notes: "",
    }),
    [defaultEmail, currentUserName]
  );

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CollabFormState>(() => ({
    contact_name: "",
    community_name: "",
    talking_to: currentUserName,
    email_sent_to: defaultEmail,
    progress: "Not Replied",
    collaboration_type: "",
    communication_channel: "WhatsApp",
    shared_link: "",
    notes: "",
  }));

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes] = await Promise.all([
        fetch("/api/community-collabs"),
        fetch("/api/team"),
      ]);
      const [cJson, tJson] = await Promise.all([cRes.json(), tRes.json()]);
      if (!cRes.ok) {
        toast({
          title: "Could not load community collabs",
          description: cJson.error,
          variant: "error",
        });
        return;
      }
      setRecords(cJson.records ?? []);
      setMigrationRequired(Boolean(cJson.migrationRequired));
      setMembers(tJson.members ?? []);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const counts = useMemo(() => {
    const map: Record<CommunityCollabProgress, number> = {
      "Not Replied": 0,
      "In Progress": 0,
      Declined: 0,
      Completed: 0,
    };
    for (const r of records) {
      map[r.progress] = (map[r.progress] ?? 0) + 1;
    }
    return map;
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (progressFilter !== "ALL" && r.progress !== progressFilter) return false;
      if (channelFilter !== "ALL" && r.communication_channel !== channelFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          r.contact_name.toLowerCase().includes(q) ||
          (r.community_name || "").toLowerCase().includes(q) ||
          (r.talking_to || "").toLowerCase().includes(q) ||
          r.email_sent_to.toLowerCase().includes(q) ||
          r.collaboration_type.toLowerCase().includes(q) ||
          (r.shared_link || "").toLowerCase().includes(q) ||
          (r.notes || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [records, progressFilter, channelFilter, search]);

  const openAddForm = () => {
    if (showForm && !editingId) {
      setShowForm(false);
      return;
    }
    setEditingId(null);
    setForm(emptyForm());
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  const openEditForm = (record: CommunityCollabRecord) => {
    setEditingId(record.id);
    setForm({
      contact_name: record.contact_name,
      community_name: record.community_name || "",
      talking_to: record.talking_to || "",
      email_sent_to: record.email_sent_to || defaultEmail,
      progress: record.progress,
      collaboration_type: record.collaboration_type || "",
      communication_channel: record.communication_channel,
      shared_link: record.shared_link || "",
      notes: record.notes || "",
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.contact_name.trim()) return;

    setSaving(true);
    try {
      const payload = {
        contact_name: form.contact_name.trim(),
        community_name: form.community_name.trim() || null,
        talking_to: form.talking_to.trim() || null,
        email_sent_to: form.email_sent_to.trim() || defaultEmail,
        progress: form.progress,
        collaboration_type: form.collaboration_type.trim(),
        communication_channel: form.communication_channel,
        shared_link: form.shared_link.trim() || null,
        notes: form.notes.trim() || null,
      };

      const url = editingId
        ? `/api/community-collabs/${editingId}`
        : "/api/community-collabs";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: editingId ? "Update failed" : "Add collab failed",
          description: json.error,
          variant: "error",
        });
        return;
      }

      toast({
        title: editingId ? "Collab row updated" : "Added to Community Collabs sheet",
        variant: "success",
      });
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleProgressChange = async (
    record: CommunityCollabRecord,
    progress: CommunityCollabProgress
  ) => {
    const previous = record.progress;
    setRecords((prev) =>
      prev.map((r) => (r.id === record.id ? { ...r, progress } : r))
    );
    const res = await fetch(`/api/community-collabs/${record.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress }),
    });
    const json = await res.json();
    if (!res.ok) {
      setRecords((prev) =>
        prev.map((r) => (r.id === record.id ? { ...r, progress: previous } : r))
      );
      toast({ title: "Status update failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: `Progress set to ${progress}`, variant: "success" });
  };

  const handleDelete = async (record: CommunityCollabRecord) => {
    const ok = await confirm({
      title: "Remove collaboration entry?",
      description: `Delete "${record.contact_name}"${
        record.community_name ? ` (${record.community_name})` : ""
      } from the Community Collabs sheet?`,
      confirmLabel: "Delete Row",
      destructive: true,
    });
    if (!ok) return;

    const res = await fetch(`/api/community-collabs/${record.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Delete failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Row removed", variant: "success" });
    setRecords((prev) => prev.filter((r) => r.id !== record.id));
  };

  const handleCopyLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: "Link copied", variant: "success" });
    } catch {
      toast({ title: "Could not copy link", variant: "error" });
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "#",
      "Person Name",
      "Community / Organisation",
      "Talking To",
      "Mail Sent To",
      "Progress",
      "Collaboration Provided",
      "Communication Channel",
      "Link Given",
      "Notes",
      "Added Date",
    ];
    const rows = filteredRecords.map((r, idx) => [
      String(idx + 1),
      r.contact_name,
      r.community_name ?? "",
      r.talking_to ?? "",
      r.email_sent_to,
      r.progress,
      r.collaboration_type,
      r.communication_channel,
      r.shared_link ?? "",
      r.notes ?? "",
      r.created_at.slice(0, 10),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map(csvEscape).join(","))
      .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `community-collabs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: `Exported ${filteredRecords.length} row${filteredRecords.length === 1 ? "" : "s"} to CSV`,
      variant: "success",
    });
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-5">
      {migrationRequired && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[12px] border border-[#DCC4AA] bg-[#F4E9DC] p-4 text-[#46291E] dark:border-[#543E30] dark:bg-[#36281F] dark:text-[#E8D2BA]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">Supabase table setup needed</p>
            <p className="mt-0.5">
              Run <code className="rounded bg-background/60 px-1 py-0.5">supabase/migrations/003_community_collabs.sql</code> in your Supabase SQL Editor to persist Community Collabs entries for signed-in accounts. Demo mode already works out of the box.
            </p>
          </div>
        </div>
      )}

      {/* Status Summary Strip (click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(
          [
            { key: "ALL", label: "Total Collabs", count: records.length },
            { key: "Not Replied", label: "Not Replied", count: counts["Not Replied"] },
            { key: "In Progress", label: "In Progress", count: counts["In Progress"] },
            { key: "Declined", label: "Declined", count: counts.Declined },
            { key: "Completed", label: "Completed", count: counts.Completed },
          ] as const
        ).map((item) => {
          const active = progressFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setProgressFilter(item.key)}
              className={`rounded-[12px] border px-4 py-3 text-left transition-colors ${
                active
                  ? "border-[#795548] bg-[#F4E9DC]/70 dark:border-[#DCC4AA] dark:bg-[#36281F]"
                  : "border-border bg-card hover:bg-muted/40"
              }`}
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.03em] text-muted-foreground">
                {item.label}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {item.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Add / Edit Collab Form Panel */}
      <div ref={formRef}>
        {showForm && (
          <Card className="border-[#DCC4AA] dark:border-[#543E30]">
            <CardHeader>
              <h2 className="text-[16px] font-semibold">
                {editingId ? "Edit Community Collab Row" : "Add Community Collab"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Log incoming community collaborations such as poster sharing, cross-promotions, or WhatsApp / Google Doc links.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Person&apos;s Name *
                  </label>
                  <Input
                    required
                    value={form.contact_name}
                    onChange={(e) =>
                      setForm({ ...form, contact_name: e.target.value })
                    }
                    placeholder="Who reached out?"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Community / Organisation
                  </label>
                  <Input
                    value={form.community_name}
                    onChange={(e) =>
                      setForm({ ...form, community_name: e.target.value })
                    }
                    placeholder="e.g. GDG Club, College Tech Community"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Talking To (Point of Contact)
                  </label>
                  <Input
                    list="collab-members-list"
                    value={form.talking_to}
                    onChange={(e) =>
                      setForm({ ...form, talking_to: e.target.value })
                    }
                    placeholder="Team member handling this"
                  />
                  <datalist id="collab-members-list">
                    {members.map((m) => (
                      <option key={m.id} value={m.display_name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Mail Sent To
                  </label>
                  <Input
                    type="email"
                    value={form.email_sent_to}
                    onChange={(e) =>
                      setForm({ ...form, email_sent_to: e.target.value })
                    }
                    placeholder={defaultEmail}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Progress</label>
                  <Select
                    value={form.progress}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        progress: e.target.value as CommunityCollabProgress,
                      })
                    }
                  >
                    {COMMUNITY_COLLAB_PROGRESSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Form of Communication
                  </label>
                  <Select
                    value={form.communication_channel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        communication_channel: e.target.value as CommunityCollabChannel,
                      })
                    }
                  >
                    {COMMUNITY_COLLAB_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium">
                    Link Given ({form.communication_channel === "WhatsApp" ? "WhatsApp Link" : "Google Doc Link"})
                  </label>
                  <Input
                    value={form.shared_link}
                    onChange={(e) =>
                      setForm({ ...form, shared_link: e.target.value })
                    }
                    placeholder={
                      form.communication_channel === "WhatsApp"
                        ? "https://chat.whatsapp.com/..."
                        : "https://docs.google.com/document/d/..."
                    }
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium">
                    What Kind of Collaboration Are We Providing?
                  </label>
                  <Textarea
                    rows={2}
                    value={form.collaboration_type}
                    onChange={(e) =>
                      setForm({ ...form, collaboration_type: e.target.value })
                    }
                    placeholder="e.g. Sharing their hackathon poster in our WhatsApp community and Instagram story, cross-promotion..."
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium">
                    Notes (Optional)
                  </label>
                  <Input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Poster deadline, follow-up date, or extra context..."
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                  <Button type="submit" size="sm" disabled={saving}>
                    <Plus className="h-3.5 w-3.5" />
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Save Changes"
                      : "Add to Sheet"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Main Sheet Card */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, mail, collab, link..."
                className="pl-9"
              />
            </div>

            <Select
              value={progressFilter}
              onChange={(e) => setProgressFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Progress</option>
              {COMMUNITY_COLLAB_PROGRESSES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>

            <Select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Channels</option>
              {COMMUNITY_COLLAB_CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={filteredRecords.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button type="button" size="sm" onClick={openAddForm}>
              <Plus className="h-3.5 w-3.5" />
              Add Collab
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredRecords.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Handshake className="h-5 w-5" />}
                title={
                  records.length === 0
                    ? "No community collabs logged yet"
                    : "No rows match your filters"
                }
                description={
                  records.length === 0
                    ? "Click Add Collab to log a person who reached out, the email sent to (default partnerships@devcatalyst.in), collaboration type, progress, and WhatsApp or Google Doc link."
                    : "Clear your search or filter selections to see all rows."
                }
                action={
                  records.length === 0 ? (
                    <Button size="sm" onClick={openAddForm}>
                      <Plus className="h-3.5 w-3.5" />
                      Add First Collab
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-border bg-muted/60 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  <tr>
                    <th className="w-10 border-r border-border px-3 py-2.5 text-center">
                      #
                    </th>
                    <th className="min-w-[170px] border-r border-border px-3.5 py-2.5">
                      Person / Community
                    </th>
                    <th className="min-w-[200px] border-r border-border px-3.5 py-2.5">
                      Talking To &amp; Mail
                    </th>
                    <th className="min-w-[150px] border-r border-border px-3.5 py-2.5">
                      Progress
                    </th>
                    <th className="min-w-[230px] border-r border-border px-3.5 py-2.5">
                      Collaboration Provided
                    </th>
                    <th className="min-w-[125px] border-r border-border px-3.5 py-2.5">
                      Communication
                    </th>
                    <th className="min-w-[180px] border-r border-border px-3.5 py-2.5">
                      Link Given
                    </th>
                    <th className="min-w-[100px] border-r border-border px-3.5 py-2.5">
                      Added
                    </th>
                    <th className="w-24 px-3 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRecords.map((r, idx) => {
                    const safeHref = normalizeExternalUrl(r.shared_link);
                    return (
                      <tr
                        key={r.id}
                        className="align-top transition-colors hover:bg-muted/25"
                      >
                        <td className="border-r border-border bg-muted/20 px-3 py-2.5 text-center text-xs tabular-nums text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5">
                          <p className="font-semibold text-foreground">
                            {r.contact_name}
                          </p>
                          {r.community_name && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {r.community_name}
                            </p>
                          )}
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5 text-xs">
                          <p className="font-medium text-foreground">
                            {r.email_sent_to}
                          </p>
                          {r.talking_to && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Handled by: {r.talking_to}
                            </p>
                          )}
                        </td>
                        <td className="border-r border-border px-3.5 py-2">
                          <Select
                            value={r.progress}
                            onChange={(e) =>
                              handleProgressChange(
                                r,
                                e.target.value as CommunityCollabProgress
                              )
                            }
                            aria-label={`Progress for ${r.contact_name}`}
                            className={`w-36 py-1 text-xs font-medium ${getStatusBadgeClass(
                              r.progress
                            )}`}
                          >
                            {COMMUNITY_COLLAB_PROGRESSES.map((p) => (
                              <option
                                key={p}
                                value={p}
                                className="bg-card text-foreground"
                              >
                                {p}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
                          {r.collaboration_type ? (
                            <p className="whitespace-pre-wrap">{r.collaboration_type}</p>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                          {r.notes && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Note: {r.notes}
                            </p>
                          )}
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5">
                          <Badge
                            className={
                              r.communication_channel === "WhatsApp"
                                ? "border-[#B8C5AD]/70 bg-[#E8EFE2] text-[#283322] dark:border-[#3D4E37] dark:bg-[#243020] dark:text-[#C5D4BA]"
                                : "border-[#DCC4AA]/80 bg-[#F4E9DC] text-[#46291E] dark:border-[#543E30] dark:bg-[#36281F] dark:text-[#E8D2BA]"
                            }
                          >
                            {r.communication_channel === "WhatsApp" ? (
                              <MessageCircle className="h-3 w-3" />
                            ) : (
                              <FileText className="h-3 w-3" />
                            )}
                            {r.communication_channel}
                          </Badge>
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5 text-xs">
                          {r.shared_link ? (
                            <div className="flex items-center gap-1.5">
                              {safeHref ? (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-[140px] items-center gap-1 truncate font-medium text-[#795548] hover:underline dark:text-[#DCC4AA]"
                                  title={r.shared_link}
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{r.shared_link}</span>
                                </a>
                              ) : (
                                <span
                                  className="max-w-[140px] truncate text-muted-foreground"
                                  title={r.shared_link}
                                >
                                  {r.shared_link}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopyLink(r.shared_link!)}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground"
                                title="Copy link"
                                aria-label="Copy link"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="border-r border-border px-3.5 py-2.5 text-xs tabular-nums text-muted-foreground">
                          {formatShortDate(r.created_at)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(r)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Edit row"
                              aria-label={`Edit ${r.contact_name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(r)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-[#F6E5DE] hover:text-[#5C2A1E] dark:hover:bg-[#3D221C] dark:hover:text-[#F2C9BC]"
                              title="Delete row"
                              aria-label={`Delete ${r.contact_name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
