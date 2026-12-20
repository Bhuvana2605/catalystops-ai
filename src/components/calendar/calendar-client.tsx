"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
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
import type {
  CalendarEntryType,
  EventRecord,
  GoogleCalendarConnectionStatus,
  ProjectRecord,
  UnifiedCalendarItem,
  WorkspaceMemberRecord,
} from "@/lib/types";
import { formatShortDate, getKolkataDateString } from "@/lib/utils";

const ENTRY_TYPE_STYLES: Record<CalendarEntryType, string> = {
  "Historical Event":
    "border-[#B8C5AD] bg-[#E8EFE2] text-[#283322]",
  "Upcoming Event":
    "border-[#795548]/40 bg-[#EFE8DC] text-[#382820]",
  "Project Milestone":
    "border-[#DCC4AA] bg-[#F4E9DC] text-[#46291E]",
  "Task Deadline":
    "border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]",
  "Registration Window":
    "border-[#B8C5AD] bg-[#E8EFE2]/80 text-[#283322]",
  "Partnership Follow-up":
    "border-[#DCC4AA] bg-[#F4E9DC]/70 text-[#46291E]",
  "Internal Meeting":
    "border-[#E7DED2] bg-[#FFFCF6] text-[#382820]",
  Custom:
    "border-[#E7DED2] bg-[#F7F2E9] text-[#796C63]",
};

const ALL_ENTRY_TYPES: CalendarEntryType[] = [
  "Historical Event",
  "Upcoming Event",
  "Project Milestone",
  "Task Deadline",
  "Registration Window",
  "Partnership Follow-up",
  "Internal Meeting",
  "Custom",
];

export function CalendarClient() {
  const { toast, confirm } = useApp();
  const [items, setItems] = useState<UnifiedCalendarItem[]>([]);
  const [undatedHistorical, setUndatedHistorical] = useState<EventRecord[]>([]);
  const [googleStatus, setGoogleStatus] =
    useState<GoogleCalendarConnectionStatus | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [view, setView] = useState<"month" | "week" | "agenda">("month");
  const [anchorDate, setAnchorDate] = useState(() => getKolkataDateString(new Date()));
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [eventFilter, setEventFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [memberFilter, setMemberFilter] = useState("ALL");

  const [showCreate, setShowCreate] = useState(false);
  const [entryForm, setEntryForm] = useState({
    title: "",
    entry_type: "Internal Meeting" as
      | "Internal Meeting"
      | "Project Milestone"
      | "Registration Window"
      | "Custom",
    date: getKolkataDateString(new Date()),
    time: "18:00",
    all_day: false,
    related_event_id: "",
    related_project_id: "",
    assigned_member_name: "",
    location_or_link: "",
    description: "",
  });

  // Google Calendar export selection
  const [selectedForExport, setSelectedForExport] = useState<Set<string>>(new Set());
  const [confirmGoogleExport, setConfirmGoogleExport] = useState(false);
  const [exportingGoogle, setExportingGoogle] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, evtRes, projRes, teamRes] = await Promise.all([
        fetch("/api/calendar"),
        fetch("/api/events"),
        fetch("/api/projects"),
        fetch("/api/team"),
      ]);
      const [calJ, evtJ, projJ, teamJ] = await Promise.all([
        calRes.json(),
        evtRes.json(),
        projRes.json(),
        teamRes.json(),
      ]);
      setItems(calJ.items ?? []);
      setUndatedHistorical(calJ.undatedHistoricalEvents ?? []);
      setGoogleStatus(calJ.googleStatus ?? null);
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

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== "ALL" && item.entry_type !== typeFilter) return false;
      if (eventFilter !== "ALL" && item.related_event_id !== eventFilter) return false;
      if (projectFilter !== "ALL" && item.related_project_id !== projectFilter) return false;
      if (memberFilter !== "ALL" && item.assigned_member_name !== memberFilter) return false;
      return true;
    });
  }, [items, typeFilter, eventFilter, projectFilter, memberFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    for (const item of filteredItems) {
      map.set(item.date, [...(map.get(item.date) ?? []), item]);
    }
    return map;
  }, [filteredItems]);

  const monthDays = useMemo(() => {
    const [y, m] = anchorDate.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const startOffset = first.getUTCDay();
    const startDate = new Date(Date.UTC(y, m - 1, 1 - startOffset));
    const cells: string[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setUTCDate(startDate.getUTCDate() + i);
      cells.push(d.toISOString().slice(0, 10));
    }
    return { year: y, month: m, cells };
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const [y, m, d] = anchorDate.split("-").map(Number);
    const base = new Date(Date.UTC(y, m - 1, d));
    const dow = base.getUTCDay();
    const sunday = new Date(base);
    sunday.setUTCDate(base.getUTCDate() - dow);
    const days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const cur = new Date(sunday);
      cur.setUTCDate(sunday.getUTCDate() + i);
      days.push(cur.toISOString().slice(0, 10));
    }
    return days;
  }, [anchorDate]);

  const shiftPeriod = (dir: -1 | 1) => {
    const [y, m, d] = anchorDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (view === "month") dt.setUTCMonth(dt.getUTCMonth() + dir);
    else dt.setUTCDate(dt.getUTCDate() + dir * 7);
    setAnchorDate(dt.toISOString().slice(0, 10));
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const startAt = entryForm.all_day
      ? `${entryForm.date}T00:00:00+05:30`
      : `${entryForm.date}T${entryForm.time}:00+05:30`;

    const res = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: entryForm.title,
        entry_type: entryForm.entry_type,
        start_at: startAt,
        all_day: entryForm.all_day,
        related_event_id: entryForm.related_event_id || null,
        related_project_id: entryForm.related_project_id || null,
        assigned_member_name: entryForm.assigned_member_name || null,
        location_or_link: entryForm.location_or_link || null,
        description: entryForm.description || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Calendar entry added", variant: "success" });
    setShowCreate(false);
    setEntryForm({ ...entryForm, title: "", location_or_link: "", description: "" });
    loadAll();
  };

  const handleDeleteCustom = async (item: UnifiedCalendarItem) => {
    const ok = await confirm({
      title: "Remove Calendar Entry",
      description: `Remove "${item.title}" from the calendar?`,
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/calendar?id=${encodeURIComponent(item.source_id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const json = await res.json();
      toast({ title: "Delete failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Calendar entry removed", variant: "info" });
    loadAll();
  };

  const handleConnectGoogle = async () => {
    const res = await fetch("/api/calendar/google/auth");
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Google Calendar unavailable", description: json.error, variant: "info" });
      return;
    }
    window.location.href = json.authUrl;
  };

  const handleGoogleExport = async () => {
    if (!confirmGoogleExport || selectedForExport.size === 0) return;
    setExportingGoogle(true);
    try {
      const res = await fetch("/api/calendar/google/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          itemIds: Array.from(selectedForExport),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Export failed", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: `Exported ${json.exportedCount} item(s) to Google Calendar`,
        variant: "success",
      });
      setSelectedForExport(new Set());
      setConfirmGoogleExport(false);
      loadAll();
    } finally {
      setExportingGoogle(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    await fetch("/api/calendar/google/disconnect", { method: "POST" });
    toast({ title: "Google Calendar disconnected", variant: "info" });
    loadAll();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[8px] border border-border bg-card p-1">
            {(["month", "week", "agenda"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium capitalize ${
                  view === v
                    ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="outline" onClick={() => shiftPeriod(-1)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-[120px] text-center text-xs font-semibold">
              {new Date(`${anchorDate}T00:00:00Z`).toLocaleDateString("en-IN", {
                timeZone: "UTC",
                month: "long",
                year: "numeric",
              })}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => shiftPeriod(1)}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <span className="text-[11px] text-muted-foreground">Timezone: Asia/Kolkata</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/calendar/ics"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> Export .ICS
          </a>
          <Button type="button" size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-3.5 w-3.5" /> New Entry
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <Select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-44"
        >
          <option value="ALL">All Entry Types</option>
          {ALL_ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <Select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="w-48"
        >
          <option value="ALL">All Events</option>
          {events
            .filter((e) => !e.is_community_folder)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
        </Select>
        <Select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="w-48"
        >
          <option value="ALL">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          className="w-48"
        >
          <option value="ALL">All Team Members</option>
          {members.map((m) => (
            <option key={m.id} value={m.display_name}>
              {m.display_name}
            </option>
          ))}
        </Select>
      </div>

      {/* Create Custom Entry Form */}
      {showCreate && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">
              Add Custom Calendar Entry / Internal Meeting
            </h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateEntry} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Title *</label>
                <Input
                  required
                  value={entryForm.title}
                  onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Entry Type</label>
                <Select
                  value={entryForm.entry_type}
                  onChange={(e) =>
                    setEntryForm({
                      ...entryForm,
                      entry_type: e.target.value as typeof entryForm.entry_type,
                    })
                  }
                >
                  <option value="Internal Meeting">Internal Meeting</option>
                  <option value="Project Milestone">Project Milestone</option>
                  <option value="Registration Window">Registration Window</option>
                  <option value="Custom">Custom</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Date *</label>
                <Input
                  required
                  type="date"
                  value={entryForm.date}
                  onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Time (Asia/Kolkata)</label>
                <Input
                  type="time"
                  disabled={entryForm.all_day}
                  value={entryForm.time}
                  onChange={(e) => setEntryForm({ ...entryForm, time: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Related Project</label>
                <Select
                  value={entryForm.related_project_id}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, related_project_id: e.target.value })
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
                <label className="mb-1 block text-xs font-medium">Assigned Member</label>
                <Select
                  value={entryForm.assigned_member_name}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, assigned_member_name: e.target.value })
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
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Location / Meeting Link</label>
                <Input
                  value={entryForm.location_or_link}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, location_or_link: e.target.value })
                  }
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={entryForm.all_day}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, all_day: e.target.checked })
                    }
                  />
                  All-day entry
                </label>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium">Description</label>
                <Textarea
                  rows={2}
                  value={entryForm.description}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, description: e.target.value })
                  }
                />
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" size="sm">
                  Save Entry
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

      {/* Calendar Views */}
      {view === "month" && (
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthDays.cells.map((dateStr) => {
                const inMonth = Number(dateStr.slice(5, 7)) === monthDays.month;
                const dayItems = itemsByDate.get(dateStr) ?? [];
                return (
                  <div
                    key={dateStr}
                    className={`min-h-[96px] rounded-[8px] border p-1.5 text-[11px] ${
                      inMonth
                        ? "border-border bg-card"
                        : "border-border/50 bg-muted/30 text-muted-foreground"
                    }`}
                  >
                    <div className="mb-1 font-semibold tabular-nums">
                      {Number(dateStr.slice(8, 10))}
                    </div>
                    <div className="space-y-1">
                      {dayItems.slice(0, 3).map((item) => (
                        <Link
                          key={item.id}
                          href={item.link_href}
                          className={`block truncate rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${ENTRY_TYPE_STYLES[item.entry_type]}`}
                          title={`${item.entry_type}: ${item.title}`}
                        >
                          {item.title}
                        </Link>
                      ))}
                      {dayItems.length > 3 && (
                        <span className="block text-[10px] text-muted-foreground">
                          +{dayItems.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {view === "week" && (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((dateStr) => {
            const dayItems = itemsByDate.get(dateStr) ?? [];
            return (
              <Card key={dateStr} className="p-3">
                <p className="border-b border-border pb-2 text-xs font-semibold">
                  {formatShortDate(dateStr)}
                </p>
                <div className="mt-2 space-y-2">
                  {dayItems.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No items</p>
                  ) : (
                    dayItems.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-[6px] border p-2 text-[11px] ${ENTRY_TYPE_STYLES[item.entry_type]}`}
                      >
                        <span className="block text-[10px] font-semibold uppercase">
                          {item.entry_type}
                        </span>
                        <Link href={item.link_href} className="font-semibold hover:underline">
                          {item.title}
                        </Link>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {view === "agenda" && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">
              Upcoming & Dated Agenda ({filteredItems.length})
            </h2>
          </CardHeader>
          <CardContent>
            {filteredItems.length === 0 ? (
              <EmptyState
                icon={<CalendarIcon className="h-5 w-5" />}
                title="No dated calendar items match your filters"
                description="Add a custom entry or set due dates on tasks and events."
              />
            ) : (
              <ul className="divide-y divide-border">
                {filteredItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      {googleStatus?.connected && (
                        <input
                          type="checkbox"
                          checked={selectedForExport.has(item.id)}
                          onChange={(e) => {
                            const next = new Set(selectedForExport);
                            if (e.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            setSelectedForExport(next);
                          }}
                          className="mt-1"
                        />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {formatShortDate(item.date)}
                          </span>
                          <Badge className={ENTRY_TYPE_STYLES[item.entry_type]}>
                            {item.entry_type}
                          </Badge>
                          {item.exported_google_event_id && (
                            <Badge className="border-[#B8C5AD] bg-[#E8EFE2] text-[#283322]">
                              Exported to Google
                            </Badge>
                          )}
                        </div>
                        <Link
                          href={item.link_href}
                          className="mt-1 block text-sm font-semibold text-foreground hover:underline"
                        >
                          {item.title}
                        </Link>
                        {item.assigned_member_name && (
                          <p className="text-[11px] text-muted-foreground">
                            Owner: {item.assigned_member_name}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={item.link_href}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-border px-2.5 py-1 text-xs hover:bg-muted"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </Link>
                      {item.editable && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(item)}
                          className="p-1 text-muted-foreground hover:text-[#93000A]"
                          aria-label="Delete calendar entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Google Calendar Integration & ICS Fallback */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">
              Google Calendar Sync (Optional)
            </h2>
            <p className="text-xs text-muted-foreground">
              One-way export from CatalystOps to your selected Google Calendar (Asia/Kolkata)
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {!googleStatus?.configured ? (
              <div className="rounded-[8px] border border-[#DCC4AA] bg-[#F4E9DC]/50 p-3 dark:border-[#543E30] dark:bg-[#36281F]/50">
                <p className="font-semibold text-foreground">
                  Google OAuth Credentials Not Configured
                </p>
                <p className="mt-1 text-muted-foreground">
                  <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> are not set on this server. The internal calendar remains fully functional, and you can export all items via{" "}
                  <a href="/api/calendar/ics" className="font-semibold underline">
                    Download .ICS
                  </a>
                  .
                </p>
              </div>
            ) : !googleStatus.connected ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  Connect your Google account to export selected workspace events and task deadlines.
                </p>
                <Button type="button" size="sm" onClick={handleConnectGoogle}>
                  Connect Google Calendar
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">
                      Connected: {googleStatus.account_email || "Google Account"}
                    </p>
                    <p className="text-muted-foreground">
                      Calendar: {googleStatus.selected_calendar_name || "Primary"} · Status:{" "}
                      {googleStatus.sync_status}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleGoogleDisconnect}
                  >
                    Disconnect
                  </Button>
                </div>
                <p className="text-muted-foreground">
                  Switch to <strong>Agenda</strong> view to select events/deadlines for export.
                </p>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={confirmGoogleExport}
                    onChange={(e) => setConfirmGoogleExport(e.target.checked)}
                  />
                  Confirm exporting {selectedForExport.size} selected item(s) to Google Calendar
                </label>
                <Button
                  type="button"
                  size="sm"
                  disabled={!confirmGoogleExport || selectedForExport.size === 0 || exportingGoogle}
                  onClick={handleGoogleExport}
                >
                  {exportingGoogle ? "Exporting..." : "Export Selected to Google Calendar"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Undated Historical Events */}
        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">
              Undated Historical DevCatalyst Events ({undatedHistorical.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Historical events without verified public dates are kept out of the calendar grid rather than placed on invented dates
            </p>
          </CardHeader>
          <CardContent className="max-h-52 overflow-y-auto">
            {undatedHistorical.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                All historical events have verified dates assigned.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {undatedHistorical.map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.id}`}
                    className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] hover:bg-muted"
                  >
                    {ev.title}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
