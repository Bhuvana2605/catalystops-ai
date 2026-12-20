"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ExternalLink,
  FolderOpen,
  Lock,
  MapPin,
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
  ClassificationBadge,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import type { EventRecord } from "@/lib/types";
import { displayOrUnavailable, getStatusBadgeClass } from "@/lib/utils";

function formatEventDayBadge(dateStr: string | null): { top: string; bottom: string } {
  if (!dateStr) return { top: "REF", bottom: "—" };
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return { top: "DATE", bottom: "—" };
  return {
    top: parsed.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    bottom: String(parsed.getDate()).padStart(2, "0"),
  };
}

export function EventsClient() {
  const { toast, confirm } = useApp();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [scopeFilter, setScopeFilter] = useState<"ALL" | "WORKSPACE" | "PUBLIC">("ALL");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: "Workshop",
    event_date: "",
    venue: "",
    status: "Planned" as EventRecord["status"],
    description: "",
    collaborators: "",
    notes: "",
  });

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/events");
      const data = await res.json();
      setEvents(data.events || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const categories = useMemo(
    () => Array.from(new Set(events.map((e) => e.category))).sort(),
    [events]
  );

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      const matchesSearch =
        !search.trim() ||
        ev.title.toLowerCase().includes(search.toLowerCase()) ||
        (ev.description || "").toLowerCase().includes(search.toLowerCase()) ||
        (ev.venue || "").toLowerCase().includes(search.toLowerCase());
      const matchesCat = categoryFilter === "ALL" || ev.category === categoryFilter;
      const matchesScope =
        scopeFilter === "ALL" ||
        (scopeFilter === "PUBLIC" && ev.data_classification === "Public Verified") ||
        (scopeFilter === "WORKSPACE" && ev.data_classification !== "Public Verified");
      return matchesSearch && matchesCat && matchesScope;
    });
  }, [events, search, categoryFilter, scopeFilter]);

  const workspaceEvents = filtered.filter((e) => e.data_classification !== "Public Verified");
  const publicEvents = filtered.filter((e) => e.data_classification === "Public Verified");
  const allPublic = events.filter((e) => e.data_classification === "Public Verified");
  const totalPublicPhotos = allPublic.reduce((s, e) => s + (e.photo_count || 0), 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        category: form.category,
        event_date: form.event_date || null,
        venue: form.venue || null,
        status: form.status,
        description: form.description || null,
        associated_collaborators: form.collaborators
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        notes: form.notes || null,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Could not create event", description: data.error, variant: "error" });
      return;
    }

    toast({ title: "Event plan scheduled", variant: "success" });
    setShowCreate(false);
    setForm({
      title: "",
      category: "Workshop",
      event_date: "",
      venue: "",
      status: "Planned",
      description: "",
      collaborators: "",
      notes: "",
    });
    loadEvents();
  };

  const handleDelete = async (ev: EventRecord) => {
    const ok = await confirm({
      title: "Delete Event Plan",
      description: `Remove "${ev.title}" from your workspace? Verified public records cannot be modified.`,
      confirmLabel: "Delete Event",
      destructive: true,
    });
    if (!ok) return;

    const res = await fetch(`/api/events/${ev.id}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json();
      toast({ title: "Delete failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Event deleted", variant: "success" });
    loadEvents();
  };

  const renderEventRow = (ev: EventRecord) => {
    const isPublic = ev.data_classification === "Public Verified";
    const dateBox = formatEventDayBadge(ev.event_date);

    return (
      <article
        key={ev.id}
        className="flex flex-col justify-between gap-4 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-4">
          <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-[8px] border border-border bg-background py-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {ev.photo_count > 0 ? "PHOTOS" : dateBox.top}
            </span>
            <span className="tabular-nums text-[15px] font-semibold text-foreground">
              {ev.photo_count > 0 ? ev.photo_count : dateBox.bottom}
            </span>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/events/${ev.id}`}
                className="text-[15px] font-semibold text-foreground hover:text-[#795548] hover:underline dark:hover:text-[#DCC4AA]"
              >
                {ev.title}
              </Link>
              <ClassificationBadge classification={ev.data_classification} />
              {ev.is_community_folder && (
                <Badge className="border-[#DCC4AA]/70 bg-[#F4E9DC] text-[#46291E]">
                  <FolderOpen className="h-3 w-3" />
                  Community Photo Folder
                </Badge>
              )}
            </div>

            <p className="text-[13px] text-muted-foreground">
              {ev.category} · Date: {displayOrUnavailable(ev.event_date)} · Venue:{" "}
              {displayOrUnavailable(ev.venue)}
            </p>

            {ev.description && (
              <p className="line-clamp-2 text-[13px] text-foreground/85">
                {ev.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
          <Badge className={getStatusBadgeClass(ev.status)}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {ev.status}
          </Badge>

          <Link
            href={`/events/${ev.id}`}
            className="rounded-[8px] border border-border bg-background px-2.5 py-1 text-[12px] font-medium text-foreground transition-colors hover:border-[#795548]"
          >
            AI Planner
          </Link>

          {ev.source_url && (
            <a
              href={ev.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-[8px] border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              Source <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {isPublic ? (
            <span title="Public Verified records are read-only" className="text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handleDelete(ev)}
              className="rounded p-1 text-muted-foreground hover:bg-[#F6E5DE] hover:text-[#93000A]"
              aria-label={`Delete ${ev.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-[8px] border border-border bg-background p-1">
              {(
                [
                  { id: "ALL", label: "All records" },
                  { id: "WORKSPACE", label: "Workspace & Simulated" },
                  { id: "PUBLIC", label: "Public Verified" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeFilter(tab.id)}
                  className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    scopeFilter === tab.id
                      ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search events, venues, or descriptions..."
                className="pl-9"
              />
            </div>

            <div className="w-44">
              <Select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Button type="button" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" />
            Schedule event
          </Button>
        </div>
      </Card>

      {/* Create Event Form */}
      {showCreate && (
        <Card className="p-6">
          <h2 className="text-[16px] font-semibold text-foreground">
            Create Workspace Event Plan
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Stored separately from Public Verified DevCatalyst records with classification{" "}
            <span className="font-semibold">User Provided</span>.
          </p>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Event Title *</label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Campus AI Ops Bootcamp"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Category *</label>
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Workshop">Workshop</option>
                <option value="Meetup">Meetup</option>
                <option value="Hackathon">Hackathon</option>
                <option value="Community Event">Community Event</option>
                <option value="Speaker Session">Speaker Session</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as EventRecord["status"] })
                }
              >
                <option value="Planned">Planned</option>
                <option value="In Preparation">In Preparation</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Event Date</label>
              <Input
                type="date"
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Venue</label>
              <Input
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                placeholder="Seminar hall / Online"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Associated Collaborators (comma-separated)
              </label>
              <Input
                value={form.collaborators}
                onChange={(e) => setForm({ ...form, collaborators: e.target.value })}
                placeholder="e.g., CloudPulse Labs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Description</label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Format, audience, and preparation goals..."
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Event Plan</Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left 8 Cols: Workspace Plans + Public Directory */}
          <div className="flex flex-col gap-6 lg:col-span-8">
            {scopeFilter !== "PUBLIC" && (
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[18px] font-semibold text-foreground">
                      Upcoming & workspace plans ({workspaceEvents.length})
                    </h2>
                    <p className="text-[13px] text-muted-foreground">
                      Editable operational plans isolated to your workspace
                    </p>
                  </div>
                  <ClassificationBadge classification="Simulated" />
                </CardHeader>
                <CardContent>
                  {workspaceEvents.length === 0 ? (
                    <EmptyState
                      icon={<CalendarDays className="h-5 w-5" />}
                      title="No matching workspace event plans"
                      description="Schedule a new event plan or clear your search filters."
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {workspaceEvents.map(renderEventRow)}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {scopeFilter !== "WORKSPACE" && (
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[18px] font-semibold text-foreground">
                      DevCatalyst public event gallery ({publicEvents.length})
                    </h2>
                    <p className="text-[13px] text-muted-foreground">
                      Read-only verified folders (15 events + 1 community photo folder)
                    </p>
                  </div>
                  <ClassificationBadge classification="Public Verified" />
                </CardHeader>
                <CardContent>
                  {publicEvents.length === 0 ? (
                    <EmptyState
                      title="No matching public events"
                      description="Try adjusting your category or search query."
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {publicEvents.map(renderEventRow)}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right 4 Cols: Gallery Summary & Readiness */}
          <div className="flex flex-col gap-6 lg:col-span-4">
            <Card className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">
                    Public gallery summary
                  </h2>
                  <p className="text-[12px] text-muted-foreground">
                    Source: devcatalyst.in/event-gallery
                  </p>
                </div>
                <Badge className="border-[#B8C5AD]/60 bg-[#E8EFE2] text-[#283322] tabular-nums">
                  {totalPublicPhotos} photos
                </Badge>
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-background">
                <div className="h-full w-full rounded-full bg-[#B8C5AD]" />
              </div>

              <ul className="mt-4 divide-y divide-border text-[13px]">
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-muted-foreground">Total gallery folders</span>
                  <span className="tabular-nums font-semibold">{allPublic.length}</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-muted-foreground">Actual events</span>
                  <span className="tabular-nums font-semibold">
                    {allPublic.filter((e) => !e.is_community_folder).length}
                  </span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-muted-foreground">Community photo folders</span>
                  <span className="tabular-nums font-semibold">
                    {allPublic.filter((e) => e.is_community_folder).length}
                  </span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-muted-foreground">Verified venues recorded</span>
                  <span className="tabular-nums font-semibold">
                    {allPublic.filter((e) => Boolean(e.venue)).length}
                  </span>
                </li>
              </ul>
            </Card>

            <Card className="p-5">
              <h2 className="text-[15px] font-semibold text-foreground">
                AI Event Planner
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Open any event record on the left to generate an 8-part preparation plan
                (timeline, checklist, responsibilities, logistics, marketing, risks,
                event-day agenda, and post-event follow-up) and approve tasks into your
                workspace.
              </p>
              <div className="mt-3 flex items-center gap-2 text-[12px] text-[#795548] dark:text-[#DCC4AA]">
                <MapPin className="h-4 w-4" />
                <span>Missing public dates/venues remain &ldquo;Not publicly available&rdquo;.</span>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
