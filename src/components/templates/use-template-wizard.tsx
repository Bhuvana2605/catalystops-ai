"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Badge, Button, Input, Select } from "@/components/ui/primitives";
import type {
  EventFormat,
  EventRecord,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  TemplateRecord,
  WorkspaceMemberRecord,
} from "@/lib/types";
import { calculateAnchorDate, normaliseOrgName } from "@/lib/utils";

export function UseTemplateWizard({
  template,
  events,
  projects,
  existingTasks,
  members,
  currentUserName,
  onClose,
  onApplied,
}: {
  template: TemplateRecord;
  events: EventRecord[];
  projects: ProjectRecord[];
  existingTasks: TaskRecord[];
  members: WorkspaceMemberRecord[];
  currentUserName: string;
  onClose: () => void;
  onApplied: () => void;
}) {
  const router = useRouter();
  const { toast } = useApp();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Event
  const [eventMode, setEventMode] = useState<"existing" | "new" | "none">("new");
  const [existingEventId, setExistingEventId] = useState("");
  const [newEventTitle, setNewEventTitle] = useState("");
  const [newEventVenue, setNewEventVenue] = useState("");

  // Step 2: Project & Anchor Dates
  const [applyToExistingProject, setApplyToExistingProject] = useState(false);
  const [existingProjectId, setExistingProjectId] = useState("");
  const [projectName, setProjectName] = useState(`${template.name} Project`);
  const [projectDescription, setProjectDescription] = useState("");
  const [eventType, setEventType] = useState(
    template.applicable_event_types[0] || "Workshop"
  );
  const [eventFormat, setEventFormat] = useState<EventFormat>("Offline");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [regOpen, setRegOpen] = useState("");
  const [regClose, setRegClose] = useState("");
  const [submissionDeadline, setSubmissionDeadline] = useState("");

  // Step 3: Placeholder owner mapping
  const placeholderKeys = useMemo(() => {
    const set = new Set<string>();
    for (const p of template.owner_placeholders) set.add(p.key);
    for (const ph of template.phases) {
      for (const tk of ph.tasks) {
        if (tk.default_owner_placeholder) set.add(tk.default_owner_placeholder);
      }
    }
    return Array.from(set);
  }, [template]);

  const [ownerMapping, setOwnerMapping] = useState<Record<string, string>>({});

  // Step 4: Task selection & duplicate resolution
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const ph of template.phases) {
      for (const tk of ph.tasks) {
        const isHackathonOnly =
          tk.applicable_event_types.length === 1 &&
          tk.applicable_event_types[0] === "Hackathon";
        if (isHackathonOnly && eventType !== "Hackathon") continue;
        initial.add(tk.id);
      }
    }
    return initial;
  });
  const [duplicateResolution, setDuplicateResolution] = useState<"merge" | "retain">(
    "merge"
  );

  // Step 5: Custom overrides for dates & priorities
  const [customDueDates, setCustomDueDates] = useState<Record<string, string>>({});
  const [customPriorities, setCustomPriorities] = useState<Record<string, TaskPriority>>(
    {}
  );

  const handleEventTypeChange = (nextType: string) => {
    setEventType(nextType);
    const next = new Set<string>();
    for (const ph of template.phases) {
      for (const tk of ph.tasks) {
        if (
          tk.applicable_event_types.length > 0 &&
          !tk.applicable_event_types.includes(nextType)
        ) {
          continue;
        }
        next.add(tk.id);
      }
    }
    setSelectedTaskIds(next);
  };

  const potentialDuplicates = useMemo(() => {
    if (!applyToExistingProject || !existingProjectId) return [];
    const projTasks = existingTasks.filter((t) => t.project_id === existingProjectId);
    const titleSet = new Set(projTasks.map((t) => normaliseOrgName(t.title)));
    const dups: string[] = [];
    for (const ph of template.phases) {
      for (const tk of ph.tasks) {
        if (selectedTaskIds.has(tk.id) && titleSet.has(normaliseOrgName(tk.title))) {
          dups.push(tk.title);
        }
      }
    }
    return dups;
  }, [applyToExistingProject, existingProjectId, existingTasks, template, selectedTaskIds]);

  const anchors = useMemo(
    () => ({
      event_start: eventStart || null,
      event_end: eventEnd || null,
      registration_open: regOpen || null,
      registration_close: regClose || null,
      submission_deadline: submissionDeadline || null,
    }),
    [eventStart, eventEnd, regOpen, regClose, submissionDeadline]
  );

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const mappedOwners: Record<
        string,
        { memberId?: string | null; memberName?: string | null }
      > = {};
      for (const key of placeholderKeys) {
        const name = ownerMapping[key];
        if (name) {
          const member = members.find((m) => m.display_name === name);
          mappedOwners[key] = { memberId: member?.id ?? null, memberName: name };
        }
      }

      const res = await fetch("/api/templates/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: template.id,
          existingProjectId: applyToExistingProject ? existingProjectId : null,
          projectName,
          projectDescription: projectDescription || null,
          eventMode,
          existingEventId: eventMode === "existing" ? existingEventId : null,
          newEvent:
            eventMode === "new"
              ? {
                  title: newEventTitle.trim() || projectName,
                  category: eventType,
                  event_date: eventStart ? eventStart.slice(0, 10) : null,
                  venue: newEventVenue || null,
                  event_format: eventFormat,
                }
              : undefined,
          eventType,
          eventFormat,
          leadName: currentUserName,
          anchors,
          ownerMapping: mappedOwners,
          selectedTaskIds: Array.from(selectedTaskIds),
          customDueDates: Object.fromEntries(
            Object.entries(customDueDates).map(([k, v]) => [k, v || null])
          ),
          customPriorities,
          duplicateResolution,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Apply template failed", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: `Generated ${json.createdTasks.length} project tasks`,
        description:
          json.mergedDuplicateCount > 0
            ? `Skipped ${json.mergedDuplicateCount} duplicate task(s).`
            : "Independent task copies are now live in Task Tracker.",
        variant: "success",
      });
      onApplied();
      onClose();
      router.push("/tasks");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#382820]/45 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-[12px] border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="font-editorial text-lg font-medium">
              Use Template: {template.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              Step {step} of 6 — Generates independent project tasks without altering the master template
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6 text-[13px]">
          {/* Step 1: Select or Create Event */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="font-semibold">Step 1: Associate an Event (Optional)</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["new", "Create New Event"],
                    ["existing", "Select Existing Event"],
                    ["none", "Standalone Project"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEventMode(mode)}
                    className={`rounded-[8px] border p-3 text-left text-xs font-medium ${
                      eventMode === mode
                        ? "border-[#382820] bg-[#F4E9DC]/60 text-foreground dark:border-[#DCC4AA] dark:bg-[#36281F]/60"
                        : "border-border hover:bg-muted/40"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {eventMode === "new" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">New Event Name</label>
                    <Input
                      value={newEventTitle}
                      onChange={(e) => {
                        setNewEventTitle(e.target.value);
                        if (!applyToExistingProject) {
                          setProjectName(`${e.target.value || template.name} — Delivery`);
                        }
                      }}
                      placeholder="e.g. Agentic AI Hands-on Workshop"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Venue / Link (optional)</label>
                    <Input
                      value={newEventVenue}
                      onChange={(e) => setNewEventVenue(e.target.value)}
                      placeholder="Leave blank if TBD"
                    />
                  </div>
                </div>
              )}

              {eventMode === "existing" && (
                <div>
                  <label className="mb-1 block text-xs font-medium">Select Event</label>
                  <Select
                    value={existingEventId}
                    onChange={(e) => setExistingEventId(e.target.value)}
                  >
                    <option value="">Choose an event...</option>
                    {events
                      .filter((ev) => !ev.is_community_folder)
                      .map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({ev.category})
                        </option>
                      ))}
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Project details & Anchor Dates */}
          {step === 2 && (
            <div className="space-y-4">
              <p className="font-semibold">Step 2: Project Details & Anchor Dates</p>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={applyToExistingProject}
                  onChange={(e) => setApplyToExistingProject(e.target.checked)}
                />
                Add tasks to an existing project (detects duplicate tasks)
              </label>

              {applyToExistingProject ? (
                <div>
                  <label className="mb-1 block text-xs font-medium">Existing Project</label>
                  <Select
                    value={existingProjectId}
                    onChange={(e) => setExistingProjectId(e.target.value)}
                  >
                    <option value="">Choose project...</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Project Name *</label>
                    <Input
                      required
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Event Type</label>
                    <Select
                      value={eventType}
                      onChange={(e) => handleEventTypeChange(e.target.value)}
                    >
                      {[
                        "Workshop",
                        "Talk",
                        "Community Event",
                        "Competition",
                        "One-day Event",
                        "Hackathon",
                      ].map((et) => (
                        <option key={et} value={et}>
                          {et}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium">Project Description</label>
                    <Input
                      value={projectDescription}
                      onChange={(e) => setProjectDescription(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 rounded-[8px] border border-border bg-background/50 p-3.5 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <p className="text-xs font-semibold">
                    Anchor Dates (Leave blank if unknown — relative guidance will be preserved)
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs">Event Start Date</label>
                  <Input
                    type="date"
                    value={eventStart}
                    onChange={(e) => setEventStart(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs">Event End Date</label>
                  <Input
                    type="date"
                    value={eventEnd}
                    onChange={(e) => setEventEnd(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs">Format</label>
                  <Select
                    value={eventFormat}
                    onChange={(e) => setEventFormat(e.target.value as EventFormat)}
                  >
                    <option value="Offline">Offline</option>
                    <option value="Online">Online</option>
                    <option value="Hybrid">Hybrid</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs">Registration Opens</label>
                  <Input
                    type="date"
                    value={regOpen}
                    onChange={(e) => setRegOpen(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs">Registration Closes</label>
                  <Input
                    type="date"
                    value={regClose}
                    onChange={(e) => setRegClose(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs">Submission Deadline</label>
                  <Input
                    type="date"
                    value={submissionDeadline}
                    onChange={(e) => setSubmissionDeadline(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Map Placeholder Owners */}
          {step === 3 && (
            <div className="space-y-3">
              <p className="font-semibold">
                Step 3: Map Placeholder Owners to Workspace Members
              </p>
              <p className="text-xs text-muted-foreground">
                Leave unmapped if you prefer to keep the placeholder role label until assigned later.
              </p>
              <div className="space-y-2.5">
                {placeholderKeys.map((key) => {
                  const roleInfo = template.owner_placeholders.find((o) => o.key === key);
                  return (
                    <div
                      key={key}
                      className="grid items-center gap-3 rounded-[8px] border border-border p-3 sm:grid-cols-2"
                    >
                      <div>
                        <p className="text-xs font-semibold">{key}</p>
                        {roleInfo && (
                          <p className="text-[11px] text-muted-foreground">
                            {roleInfo.default_role}
                          </p>
                        )}
                      </div>
                      <Select
                        value={ownerMapping[key] || ""}
                        onChange={(e) =>
                          setOwnerMapping({ ...ownerMapping, [key]: e.target.value })
                        }
                      >
                        <option value="">Keep placeholder ({key})</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.display_name}>
                            {m.display_name} ({m.role})
                          </option>
                        ))}
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 4: Preview & Select Tasks */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  Step 4: Select Applicable Tasks ({selectedTaskIds.size} selected)
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const all = new Set<string>();
                      template.phases.forEach((p) =>
                        p.tasks.forEach((t) => all.add(t.id))
                      );
                      setSelectedTaskIds(all);
                    }}
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedTaskIds(new Set())}
                  >
                    Clear All
                  </Button>
                </div>
              </div>

              {potentialDuplicates.length > 0 && (
                <div className="rounded-[8px] border border-[#DDB6A5] bg-[#F6E5DE] p-3 text-xs text-[#5C2A1E]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Detected {potentialDuplicates.length} overlapping task(s) already in this project:
                  </p>
                  <p className="mt-1">{potentialDuplicates.slice(0, 5).join(", ")}</p>
                  <div className="mt-2 flex gap-4">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={duplicateResolution === "merge"}
                        onChange={() => setDuplicateResolution("merge")}
                      />
                      Merge (skip overlapping tasks)
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={duplicateResolution === "retain"}
                        onChange={() => setDuplicateResolution("retain")}
                      />
                      Retain both copies
                    </label>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {template.phases.map((ph) => {
                  const selectedInPhase = ph.tasks.filter((t) =>
                    selectedTaskIds.has(t.id)
                  ).length;
                  return (
                    <div key={ph.id} className="rounded-[8px] border border-border p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          {ph.name} ({selectedInPhase}/{ph.tasks.length})
                        </span>
                        <button
                          type="button"
                          className="text-[11px] font-medium text-[#795548] hover:underline"
                          onClick={() => {
                            const next = new Set(selectedTaskIds);
                            const allSelected = selectedInPhase === ph.tasks.length;
                            for (const t of ph.tasks) {
                              if (allSelected) next.delete(t.id);
                              else next.add(t.id);
                            }
                            setSelectedTaskIds(next);
                          }}
                        >
                          {selectedInPhase === ph.tasks.length ? "Unselect phase" : "Select phase"}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {ph.tasks.map((tk) => (
                          <label
                            key={tk.id}
                            className="flex items-start gap-2 rounded-[6px] px-1.5 py-1 text-xs hover:bg-muted/40"
                          >
                            <input
                              type="checkbox"
                              checked={selectedTaskIds.has(tk.id)}
                              onChange={(e) => {
                                const next = new Set(selectedTaskIds);
                                if (e.target.checked) next.add(tk.id);
                                else next.delete(tk.id);
                                setSelectedTaskIds(next);
                              }}
                              className="mt-0.5"
                            />
                            <span className="flex-1">{tk.title}</span>
                            {tk.is_optional && (
                              <Badge className="border-border bg-muted text-[10px]">
                                Optional
                              </Badge>
                            )}
                            {tk.is_recurring_weekly && (
                              <Badge className="border-[#B8C5AD] bg-[#E8EFE2] text-[10px] text-[#283322]">
                                Weekly
                              </Badge>
                            )}
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 5: Review Deadlines, Priorities & Dependencies */}
          {step === 5 && (
            <div className="space-y-3">
              <p className="font-semibold">
                Step 5: Review Relative Deadlines, Calculated Dates & Priorities
              </p>
              <p className="text-xs text-muted-foreground">
                Explicit relative offsets (e.g. &ldquo;7 days before event&rdquo;) resolve automatically when the anchor date is entered. Vague guidance (&ldquo;Planning phase&rdquo;) stays unset unless you choose a date manually.
              </p>
              <div className="max-h-[45vh] space-y-2 overflow-y-auto">
                {template.phases.flatMap((ph) =>
                  ph.tasks
                    .filter((tk) => selectedTaskIds.has(tk.id))
                    .map((tk) => {
                      const autoDate = calculateAnchorDate({
                        anchorType: tk.anchor_type,
                        offsetDays: tk.relative_offset_days,
                        anchors,
                      });
                      const currentDate =
                        customDueDates[tk.id] !== undefined
                          ? customDueDates[tk.id]
                          : autoDate || "";
                      const currentPriority =
                        customPriorities[tk.id] ?? tk.default_priority;
                      return (
                        <div
                          key={tk.id}
                          className="grid items-center gap-2 rounded-[8px] border border-border p-2.5 text-xs sm:grid-cols-12"
                        >
                          <div className="sm:col-span-5">
                            <p className="font-medium">{tk.title}</p>
                            <p className="text-[11px] text-muted-foreground">
                              Guidance: {tk.relative_deadline_guidance || "Manual"}
                              {tk.dependency_titles.length > 0
                                ? ` · Depends on: ${tk.dependency_titles.join(", ")}`
                                : ""}
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-[11px] text-muted-foreground">
                              {ownerMapping[tk.default_owner_placeholder] ||
                                tk.default_owner_placeholder}
                            </span>
                          </div>
                          <div className="sm:col-span-2">
                            <Select
                              value={currentPriority}
                              onChange={(e) =>
                                setCustomPriorities({
                                  ...customPriorities,
                                  [tk.id]: e.target.value as TaskPriority,
                                })
                              }
                              className="py-1 text-xs"
                            >
                              <option value="Low">Low</option>
                              <option value="Medium">Medium</option>
                              <option value="High">High</option>
                              <option value="Urgent">Urgent</option>
                            </Select>
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              type="date"
                              value={currentDate}
                              onChange={(e) =>
                                setCustomDueDates({
                                  ...customDueDates,
                                  [tk.id]: e.target.value,
                                })
                              }
                              className="py-1 text-xs"
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          )}

          {/* Step 6: Confirm & Generate */}
          {step === 6 && (
            <div className="space-y-4">
              <p className="font-semibold">Step 6: Confirm & Generate Project</p>
              <div className="grid gap-3 rounded-[10px] border border-border bg-background/60 p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Template:</span>{" "}
                  <strong>{template.name}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Target Project:</span>{" "}
                  <strong>
                    {applyToExistingProject
                      ? projects.find((p) => p.id === existingProjectId)?.name || "Selected"
                      : projectName}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Tasks to generate:</span>{" "}
                  <strong>{selectedTaskIds.size}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Event Start Anchor:</span>{" "}
                  <strong>{eventStart || "Unset (relative guidance retained)"}</strong>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Generated tasks will be independent workspace copies. Editing them in Task Tracker will never alter the protected master template.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-6 py-3.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5 | 6)}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          <div className="flex gap-2">
            {step < 6 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep((s) => Math.min(6, s + 1) as 1 | 2 | 3 | 4 | 5 | 6)}
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={submitting || selectedTaskIds.size === 0}
                onClick={handleSubmit}
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Generating..." : "Confirm & Generate Project"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
