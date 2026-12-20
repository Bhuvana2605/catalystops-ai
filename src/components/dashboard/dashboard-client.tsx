"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  Plus,
  Search,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  DashboardMetrics,
  EventFormat,
  EventRecord,
  WorkspaceRole,
} from "@/lib/types";
import {
  formatShortDate,
  isEventMissingDetails,
} from "@/lib/utils";

const WARM_PALETTE = [
  "#382820", // Deep Espresso
  "#C9932B", // Ochre Gold
  "#4F7A65", // Forest Sage Green
  "#4A6B8A", // Slate Blue
  "#B5653B", // Terracotta
  "#8A4F6B", // Muted Plum
];

const CATEGORY_COLORS: Record<string, string> = {
  Event: "#382820",
  Workshop: "#C9932B",
  "Collaboration Hackathon": "#4F7A65",
  "Flagship Event": "#8A4F6B",
  "Community Collaboration Hackathon": "#4A6B8A",
  "Community Collaboration Workshop": "#B5653B",
};

type ChartKey =
  | "category"
  | "period"
  | "attendance"
  | "projects"
  | "outreach";

export function DashboardClient({
  initialQuery = "",
  userRole = "Admin",
}: {
  initialQuery?: string;
  userRole?: WorkspaceRole;
}) {
  const { toast } = useApp();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [chartTab, setChartTab] = useState<ChartKey>("category");
  const [search, setSearch] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [missingOnly, setMissingOnly] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<"all" | "public" | "workspace">("all");

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [newEvent, setNewEvent] = useState({
    title: "",
    category: "Workshop",
    description: "",
    event_date: "",
    venue: "",
    event_format: "" as "" | EventFormat,
    official_event_url: "",
    collaborators: "",
    status: "Completed" as EventRecord["status"],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, eRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/events"),
      ]);
      const [mJson, eJson] = await Promise.all([mRes.json(), eRes.json()]);
      setMetrics(mJson);
      setEvents(eJson.events ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const e of events) {
      if (!e.is_community_folder) set.add(e.category);
    }
    return Array.from(set).sort();
  }, [events]);

  const nonFolderEvents = useMemo(
    () => events.filter((e) => !e.is_community_folder),
    [events]
  );

  const filteredEvents = useMemo(() => {
    return nonFolderEvents.filter((ev) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        (ev.venue || "").toLowerCase().includes(q) ||
        ev.associated_collaborators.some((c) => c.toLowerCase().includes(q));
      const matchesCategory =
        categoryFilter === "ALL" || ev.category === categoryFilter;
      const matchesMissing = !missingOnly || isEventMissingDetails(ev);
      const matchesScope =
        scopeFilter === "all" ||
        (scopeFilter === "public" && ev.data_classification === "Public Verified") ||
        (scopeFilter === "workspace" && ev.data_classification !== "Public Verified");
      return matchesSearch && matchesCategory && matchesMissing && matchesScope;
    });
  }, [nonFolderEvents, search, categoryFilter, missingOnly, scopeFilter]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEvent(true);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newEvent.title,
          category: newEvent.category,
          description: newEvent.description || null,
          event_date: newEvent.event_date || null,
          venue: newEvent.venue || null,
          event_format: newEvent.event_format || null,
          official_event_url: newEvent.official_event_url || null,
          associated_collaborators: newEvent.collaborators
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          status: newEvent.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Could not add event", description: json.error, variant: "error" });
        return;
      }
      toast({ title: "Event added to directory", variant: "success" });
      setShowAddEvent(false);
      setNewEvent({
        title: "",
        category: "Workshop",
        description: "",
        event_date: "",
        venue: "",
        event_format: "",
        official_event_url: "",
        collaborators: "",
        status: "Completed",
      });
      loadData();
    } finally {
      setSavingEvent(false);
    }
  };

  if (loading || !metrics) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Portfolio Metrics */}
      <section aria-label="Historical event portfolio metrics" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Historical Event Portfolio (Verified Records)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-[12px] font-medium text-muted-foreground">
              Total events conducted
            </p>
            <p className="mt-1.5 tabular-nums text-[28px] font-semibold leading-tight text-foreground">
              {metrics.portfolio.totalEventsConducted}
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-[12px] font-medium text-muted-foreground">
              Collaborators
            </p>
            <p className="mt-1.5 tabular-nums text-[28px] font-semibold leading-tight text-foreground">
              {metrics.portfolio.publiclyDocumentedCollaborators}
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-[12px] font-medium text-muted-foreground">
              Event categories
            </p>
            <p className="mt-1.5 tabular-nums text-[28px] font-semibold leading-tight text-foreground">
              {metrics.portfolio.eventCategoriesCount}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {metrics.portfolio.missingDetailsEventsCount} events with missing details
            </p>
          </Card>
        </div>
      </section>

      {/* Operational Metrics */}
      <section aria-label="Operational overview metrics" className="space-y-2.5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
          Daily Operations Status
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <Link href="/tasks" className="block transition-opacity hover:opacity-90">
            <Card className="p-4">
              <p className="text-[12px] font-medium text-muted-foreground">Active projects</p>
              <p className="mt-1.5 tabular-nums text-[26px] font-semibold text-foreground">
                {metrics.operational.activeProjectsCount}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {metrics.charts.projectCompletion.length > 0
                  ? metrics.charts.projectCompletion.map((p) => p.project).join(" · ")
                  : "Open workspace delivery projects"}
              </p>
            </Card>
          </Link>

          <Link href="/calendar" className="block transition-opacity hover:opacity-90">
            <Card className="p-4">
              <p className="text-[12px] font-medium text-muted-foreground">Upcoming events</p>
              <p className="mt-1.5 tabular-nums text-[26px] font-semibold text-foreground">
                {metrics.operational.upcomingEventsCount}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Planned, in preparation, or confirmed
              </p>
            </Card>
          </Link>

          <Link href="/tasks" className="block transition-opacity hover:opacity-90">
            <Card className="p-4">
              <p className="text-[12px] font-medium text-muted-foreground">Pending tasks</p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="tabular-nums text-[26px] font-semibold text-foreground">
                  {metrics.operational.pendingTasksCount}
                </span>
                {metrics.operational.overdueTasksCount > 0 && (
                  <Badge className="border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]">
                    {metrics.operational.overdueTasksCount} overdue
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Of {metrics.operational.totalWorkspaceTasks} applicable tasks
              </p>
            </Card>
          </Link>

          <Link href="/outreach" className="block transition-opacity hover:opacity-90">
            <Card className="p-4">
              <p className="text-[12px] font-medium text-muted-foreground">
                Pending outreach approvals
              </p>
              <p className="mt-1.5 tabular-nums text-[26px] font-semibold text-foreground">
                {metrics.operational.pendingOutreachApprovalsCount}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Drafts awaiting Admin sign-off
              </p>
            </Card>
          </Link>
        </div>
      </section>

      {/* Charts & Milestone Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-[16px] font-semibold text-foreground">
                Portfolio & Operations Analytics
              </h2>
              <p className="text-[12px] text-muted-foreground">
                Computed strictly from recorded database fields; unknown dates and attendance are not fabricated
              </p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-[8px] border border-border bg-background p-1">
              {(
                [
                  ["category", "Categories"],
                  ["period", "By Month"],
                  ...(metrics.charts.attendanceByEvent.length > 0
                    ? ([["attendance", "Attendance"]] as const)
                    : []),
                  ["projects", "Projects"],
                  ["outreach", "Outreach"],
                ] as Array<[ChartKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChartTab(key)}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    chartTab === key
                      ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="h-72 pt-4">
            {chartTab === "category" && (
              metrics.charts.eventsByCategory.length === 0 ? (
                <EmptyState
                  title="No event categories recorded"
                  description="Conducted events will appear here grouped by category."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics.charts.eventsByCategory}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="45%"
                      innerRadius={50}
                      outerRadius={82}
                      paddingAngle={2}
                      label={({ name, value }) => `${name} (${value})`}
                    >
                      {metrics.charts.eventsByCategory.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={
                            CATEGORY_COLORS[entry.category] ??
                            WARM_PALETTE[idx % WARM_PALETTE.length]
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )
            )}

            {chartTab === "period" && (
              metrics.charts.eventsByPeriod.length === 0 ? (
                <EmptyState
                  title="No dated historical events recorded yet"
                  description={`The ${metrics.portfolio.totalEventsConducted} historical events imported from devcatalyst.in do not list exact calendar dates publicly. Add verified dates in the Event Detail editor to view chronological trends.`}
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.charts.eventsByPeriod} margin={{ top: 10, right: 16, left: -16, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7DED2" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#796C63" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#796C63" }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Events" fill="#795548" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )
            )}

            {chartTab === "attendance" && (
              metrics.charts.attendanceByEvent.length === 0 ? (
                <EmptyState
                  title="No confirmed attendance counts recorded yet"
                  description={`0 of ${metrics.portfolio.attendanceTotalEvents} conducted events have verified participant attendance recorded. Registration counts are intentionally excluded.`}
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.charts.attendanceByEvent} margin={{ top: 10, right: 16, left: -12, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7DED2" vertical={false} />
                    <XAxis dataKey="event" tick={{ fontSize: 11, fill: "#796C63" }} interval={0} angle={-12} textAnchor="end" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#796C63" }} />
                    <Tooltip
                      formatter={(_value, _name, item) => [
                        (item?.payload as { label?: string } | undefined)?.label ?? String(_value ?? ""),
                        "Attendance",
                      ]}
                    />
                    <Bar dataKey="attendance" name="Attendance" fill="#B8C5AD" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )
            )}

            {chartTab === "projects" && (
              metrics.charts.projectCompletion.length === 0 ? (
                <EmptyState
                  title="No active projects"
                  description="Create a project or apply a template to track completion progress."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={metrics.charts.projectCompletion}
                    margin={{ top: 8, right: 20, left: 20, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7DED2" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#796C63" }} />
                    <YAxis type="category" dataKey="project" width={140} tick={{ fontSize: 11, fill: "#796C63" }} />
                    <Tooltip formatter={(val) => [`${val}%`, "Completion"]} />
                    <Bar dataKey="progress" fill="#382820" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )
            )}

            {chartTab === "outreach" && (
              metrics.charts.outreachByStatus.length === 0 ? (
                <EmptyState
                  title="No outreach records yet"
                  description="Add partnership opportunities in Outreach to view status distribution."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.charts.outreachByStatus} margin={{ top: 10, right: 16, left: -16, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7DED2" vertical={false} />
                    <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#796C63" }} interval={0} angle={-15} textAnchor="end" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#796C63" }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Outreach Records" fill="#DCC4AA" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )
            )}
          </CardContent>
        </Card>

        {/* Chronological Community Milestone Timeline */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <h2 className="text-[16px] font-semibold text-foreground">
              Community Milestone Timeline
            </h2>
            <p className="text-[12px] text-muted-foreground">
              Verified public events ordered by recorded date
            </p>
          </CardHeader>
          <CardContent className="max-h-72 overflow-y-auto">
            <ol className="space-y-3 border-l-2 border-[#DCC4AA] pl-4">
              {metrics.milestones.map((m) => (
                <li key={m.id} className="relative text-[12px]">
                  <span
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-[#382820] bg-[#F7F2E9]"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Link
                      href={`/events/${m.id}`}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {m.title}
                    </Link>
                    <Badge className="border-[#B8C5AD]/60 bg-[#E8EFE2] tabular-nums text-[#283322] dark:border-[#3D4E37] dark:bg-[#243020] dark:text-[#C5D4BA]">
                      {m.date ? formatShortDate(m.date) : "Date TBD"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {m.category}
                    {m.venue ? ` · ${m.venue}` : ""}
                  </p>
                  {m.collaborators.length > 0 && (
                    <p className="mt-0.5 text-[11px] text-[#795548] dark:text-[#DCC4AA]">
                      Collaborators: {m.collaborators.join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      {/* Searchable Historical Event Directory */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[18px] font-semibold text-foreground">
              Historical & Workspace Event Directory
            </h2>
            <p className="text-[12px] text-muted-foreground">
              Inspect verified DevCatalyst events, filter incomplete records, or edit details as Admin
            </p>
          </div>
          {userRole === "Admin" && (
            <Button type="button" size="sm" onClick={() => setShowAddEvent((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              Add Event Record
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {showAddEvent && (
            <form
              onSubmit={handleCreateEvent}
              className="grid gap-3 rounded-[10px] border border-[#DCC4AA] bg-[#F4E9DC]/40 p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#543E30] dark:bg-[#36281F]/40"
            >
              <div>
                <label className="mb-1 block text-xs font-medium">Event Name *</label>
                <Input
                  required
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  placeholder="e.g. Cloud Native Meetup"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Category *</label>
                <Input
                  required
                  value={newEvent.category}
                  onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                  placeholder="Workshop / Meetup / Hackathon"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Start Date (leave blank if unknown)</label>
                <Input
                  type="date"
                  value={newEvent.event_date}
                  onChange={(e) => setNewEvent({ ...newEvent, event_date: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Venue</label>
                <Input
                  value={newEvent.venue}
                  onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
                  placeholder="Leave blank if unknown"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Format</label>
                <Select
                  value={newEvent.event_format}
                  onChange={(e) =>
                    setNewEvent({
                      ...newEvent,
                      event_format: e.target.value as "" | EventFormat,
                    })
                  }
                >
                  <option value="">Unspecified</option>
                  <option value="Offline">Offline</option>
                  <option value="Online">Online</option>
                  <option value="Hybrid">Hybrid</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Status</label>
                <Select
                  value={newEvent.status}
                  onChange={(e) =>
                    setNewEvent({
                      ...newEvent,
                      status: e.target.value as EventRecord["status"],
                    })
                  }
                >
                  <option value="Completed">Completed</option>
                  <option value="Planned">Planned</option>
                  <option value="In Preparation">In Preparation</option>
                  <option value="Confirmed">Confirmed</option>
                </Select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-medium">Description</label>
                <Textarea
                  rows={2}
                  value={newEvent.description}
                  onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                <Button type="submit" size="sm" disabled={savingEvent}>
                  {savingEvent ? "Saving..." : "Save Event"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddEvent(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by event name, category, venue, or collaborator..."
                className="pl-9"
              />
            </div>

            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-44"
            >
              <option value="ALL">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select
              value={scopeFilter}
              onChange={(e) =>
                setScopeFilter(e.target.value as "all" | "public" | "workspace")
              }
              className="w-44"
            >
              <option value="all">All records</option>
              <option value="public">Public Verified only</option>
              <option value="workspace">Workspace / Upcoming</option>
            </Select>

            <button
              type="button"
              onClick={() => setMissingOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-2 text-xs font-medium transition-colors ${
                missingOnly
                  ? "border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Missing Event Details (
              {nonFolderEvents.filter((e) => isEventMissingDetails(e)).length})
            </button>
          </div>

          {/* Compact Table */}
          {filteredEvents.length === 0 ? (
            <EmptyState
              title="No matching events"
              description="Try clearing search or filter criteria."
            />
          ) : (
            <div className="overflow-x-auto rounded-[8px] border border-border">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Event</th>
                    <th className="px-3.5 py-2.5">Category</th>
                    <th className="px-3.5 py-2.5">Date</th>
                    <th className="px-3.5 py-2.5">Venue</th>
                    <th className="px-3.5 py-2.5">Attendance</th>
                    <th className="px-3.5 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-muted/30">
                        <td className="px-3.5 py-2.5">
                          <Link
                            href={`/events/${ev.id}`}
                            className="font-semibold text-foreground hover:underline"
                          >
                            {ev.title}
                          </Link>
                          {ev.associated_collaborators.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">
                              {ev.associated_collaborators.join(", ")}
                            </p>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs">{ev.category}</td>
                        <td className="px-3.5 py-2.5 text-xs tabular-nums">
                          {ev.start_at || ev.event_date
                            ? formatShortDate(ev.start_at || ev.event_date)
                            : <span className="text-muted-foreground">Unknown</span>}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs">
                          {ev.venue || <span className="text-muted-foreground">Unknown</span>}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs tabular-nums">
                          {ev.attendance_display
                            ? ev.attendance_display
                            : ev.actual_attendance !== null && ev.actual_attendance !== undefined
                            ? ev.actual_attendance
                            : <span className="text-muted-foreground">Not recorded</span>}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/events/${ev.id}`}
                              className="rounded-[6px] border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                            >
                              {userRole === "Admin" ? "View / Edit" : "View"}
                            </Link>
                            {ev.source_url && (
                              <a
                                href={ev.source_url}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Official source for ${ev.title}`}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
