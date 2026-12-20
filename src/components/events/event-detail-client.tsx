"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  FolderKanban,
  Lock,
  Save,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ClassificationBadge,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import type {
  EventFormat,
  EventRecord,
  ProjectRecord,
  TaskRecord,
  WorkspaceRole,
} from "@/lib/types";
import {
  displayOrUnavailable,
  getStatusBadgeClass,
  isEventMissingDetails,
} from "@/lib/utils";

export function EventDetailClient({
  eventId,
  userRole = "Admin",
}: {
  eventId: string;
  userRole?: WorkspaceRole;
}) {
  const { toast } = useApp();
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [linkedTasks, setLinkedTasks] = useState<TaskRecord[]>([]);
  const [linkedProjects, setLinkedProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: "",
    description: "",
    start_at: "",
    end_at: "",
    venue: "",
    event_format: "" as "" | EventFormat,
    registration_count: "",
    actual_attendance: "",
    team_size: "",
    speakers_text: "",
    collaborators_text: "",
    outcomes: "",
    gallery_url: "",
    official_event_url: "",
    source_url: "",
    status: "Completed" as EventRecord["status"],
    verification_status: "Partial" as EventRecord["verification_status"],
    notes: "",
  });

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}`);
      if (!res.ok) {
        setEvent(null);
        return;
      }
      const data = await res.json();
      const ev: EventRecord = data.event;
      setEvent(ev);
      setLinkedTasks(data.tasks || []);
      setLinkedProjects(data.projects || []);
      setForm({
        title: ev.title,
        category: ev.category,
        description: ev.description || "",
        start_at: ev.start_at ? ev.start_at.slice(0, 16) : ev.event_date ? `${ev.event_date}T09:00` : "",
        end_at: ev.end_at ? ev.end_at.slice(0, 16) : "",
        venue: ev.venue || "",
        event_format: ev.event_format || "",
        registration_count:
          ev.registration_count !== null && ev.registration_count !== undefined
            ? String(ev.registration_count)
            : "",
        actual_attendance:
          ev.actual_attendance !== null && ev.actual_attendance !== undefined
            ? String(ev.actual_attendance)
            : "",
        team_size:
          ev.team_size !== null && ev.team_size !== undefined
            ? String(ev.team_size)
            : "",
        speakers_text: (ev.speaker_info || [])
          .map((s) => `${s.name}${s.organisation ? ` (${s.organisation})` : ""}`)
          .join(", "),
        collaborators_text: (ev.associated_collaborators || []).join(", "),
        outcomes: ev.outcomes || "",
        gallery_url: ev.gallery_url || "",
        official_event_url: ev.official_event_url || "",
        source_url: ev.source_url || "",
        status: ev.status,
        verification_status: ev.verification_status,
        notes: ev.notes || "",
      });
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const canEdit =
    event?.data_classification === "Public Verified"
      ? userRole === "Admin"
      : userRole === "Admin" || userRole === "Project Lead";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setSaving(true);
    try {
      const speakers = form.speakers_text
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, public_permission: true }));

      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          category: form.category.trim(),
          description: form.description.trim() || null,
          start_at: form.start_at ? `${form.start_at}:00+05:30` : null,
          end_at: form.end_at ? `${form.end_at}:00+05:30` : null,
          event_date: form.start_at ? form.start_at.slice(0, 10) : null,
          venue: form.venue.trim() || null,
          event_format: form.event_format || null,
          registration_count: form.registration_count.trim()
            ? Number(form.registration_count)
            : null,
          actual_attendance: form.actual_attendance.trim()
            ? Number(form.actual_attendance)
            : null,
          team_size: form.team_size.trim() ? Number(form.team_size) : null,
          speaker_info: speakers,
          associated_collaborators: form.collaborators_text
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          outcomes: form.outcomes.trim() || null,
          gallery_url: form.gallery_url.trim() || null,
          official_event_url: form.official_event_url.trim() || null,
          source_url: form.source_url.trim() || null,
          status: form.status,
          verification_status: form.verification_status,
          notes: form.notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: json.error, variant: "error" });
        return;
      }
      toast({ title: "Event record updated", variant: "success" });
      loadDetail();
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  if (!event) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium">Event record not found.</p>
        <Link href="/" className="mt-3 inline-block text-xs text-[#795548] underline">
          Return to Overview
        </Link>
      </Card>
    );
  }

  const missingDetails = isEventMissingDetails(event);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#795548] hover:underline dark:text-[#DCC4AA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Event Directory
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <ClassificationBadge classification={event.data_classification} />
          <Badge className={getStatusBadgeClass(event.verification_status)}>
            {event.verification_status}
          </Badge>
          {missingDetails && (
            <Badge className="border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]">
              <AlertTriangle className="h-3 w-3" /> Missing Event Details
            </Badge>
          )}
        </div>
      </div>

      {/* Section 1: Public Historical / Event Record */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold">
              {event.data_classification === "Public Verified"
                ? "Public Historical Event Record"
                : "Event Record"}
            </h2>
            <p className="text-[12px] text-muted-foreground">
              Unknown values remain null unless verified and entered by an Admin.
            </p>
          </div>
          {!canEdit && (
            <Badge className="border-border bg-muted text-muted-foreground">
              <Lock className="h-3 w-3" /> Read-only for {userRole}
            </Badge>
          )}
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Event Name</label>
              <Input
                disabled={!canEdit}
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Event Category</label>
              <Input
                disabled={!canEdit}
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Event Format</label>
              <Select
                disabled={!canEdit}
                value={form.event_format}
                onChange={(e) =>
                  setForm({ ...form, event_format: e.target.value as "" | EventFormat })
                }
              >
                <option value="">Unknown / Unspecified</option>
                <option value="Offline">Offline</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Start Date & Time</label>
              <Input
                disabled={!canEdit}
                type="datetime-local"
                value={form.start_at}
                onChange={(e) => setForm({ ...form, start_at: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">End Date & Time</label>
              <Input
                disabled={!canEdit}
                type="datetime-local"
                value={form.end_at}
                onChange={(e) => setForm({ ...form, end_at: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Venue</label>
              <Input
                disabled={!canEdit}
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                placeholder="Not publicly available"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Registration Count</label>
              <Input
                disabled={!canEdit}
                type="number"
                min={0}
                value={form.registration_count}
                onChange={(e) => setForm({ ...form, registration_count: e.target.value })}
                placeholder="Null if unknown"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Actual Confirmed Attendance</label>
              <Input
                disabled={!canEdit}
                type="number"
                min={0}
                value={form.actual_attendance}
                onChange={(e) => setForm({ ...form, actual_attendance: e.target.value })}
                placeholder="Null if unknown"
              />
              {event.attendance_display && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Displayed range: {event.attendance_display}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Organising / Volunteer Team Size</label>
              <Input
                disabled={!canEdit}
                type="number"
                min={0}
                value={form.team_size}
                onChange={(e) => setForm({ ...form, team_size: e.target.value })}
                placeholder="Null if unknown"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Collaborators (comma-separated)</label>
              <Input
                disabled={!canEdit}
                value={form.collaborators_text}
                onChange={(e) => setForm({ ...form, collaborators_text: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Public Speaker Info (if permitted)</label>
              <Input
                disabled={!canEdit}
                value={form.speakers_text}
                onChange={(e) => setForm({ ...form, speakers_text: e.target.value })}
                placeholder="None publicly listed"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Verification Status</label>
              <Select
                disabled={!canEdit}
                value={form.verification_status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    verification_status: e.target.value as EventRecord["verification_status"],
                  })
                }
              >
                <option value="Verified">Verified</option>
                <option value="Partial">Partial</option>
                <option value="Missing Details">Missing Details</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Official Event URL</label>
              <Input
                disabled={!canEdit}
                value={form.official_event_url}
                onChange={(e) => setForm({ ...form, official_event_url: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Public Gallery Link</label>
              <Input
                disabled={!canEdit}
                value={form.gallery_url}
                onChange={(e) => setForm({ ...form, gallery_url: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Source URL</label>
              <Input
                disabled={!canEdit}
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium">Description</label>
              <Textarea
                disabled={!canEdit}
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium">Event Outcomes</label>
              <Textarea
                disabled={!canEdit}
                rows={2}
                value={form.outcomes}
                onChange={(e) => setForm({ ...form, outcomes: e.target.value })}
                placeholder="Documented public outcomes only"
              />
            </div>

            {canEdit && (
              <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving changes..." : "Save Event Details"}
                </Button>
                {event.source_url && (
                  <a
                    href={event.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#795548] hover:underline dark:text-[#DCC4AA]"
                  >
                    Open Source URL <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Section 2: Private Internal Project Information (Explicitly Separated) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold">
                Internal Project & Operations Context
              </h2>
              <p className="text-[12px] text-muted-foreground">
                Private operational projects and tasks linked to this event (kept separate from public records)
              </p>
            </div>
            <Link href="/templates">
              <Button size="sm" variant="outline">
                <FolderKanban className="h-3.5 w-3.5" />
                Apply Template to Event
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[8px] border border-border p-3 text-xs">
              <p className="font-semibold text-foreground">Linked Projects ({linkedProjects.length})</p>
              {linkedProjects.length === 0 ? (
                <p className="mt-1 text-muted-foreground">No internal project linked yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {linkedProjects.map((p) => (
                    <li key={p.id} className="flex items-center justify-between">
                      <Link href="/tasks" className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      <Badge className={getStatusBadgeClass(p.status)}>
                        {p.status} · {p.progress}%
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-[8px] border border-border p-3 text-xs">
              <p className="font-semibold text-foreground">Linked Tasks ({linkedTasks.length})</p>
              {linkedTasks.length === 0 ? (
                <p className="mt-1 text-muted-foreground">No tasks linked to this event.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {linkedTasks.slice(0, 6).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{t.title}</span>
                      <Badge className={getStatusBadgeClass(t.status)}>{t.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Internal Notes:</span>{" "}
            {displayOrUnavailable(event.notes)}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
