"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Columns3,
  FolderKanban,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { TaskDetailDrawer } from "@/components/tasks/task-detail-drawer";
import {
  AIUnavailableBanner,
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
  TASK_STATUSES,
  type EventRecord,
  type ProjectRecord,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type TeamRecord,
  type WorkspaceMemberRecord,
  type WorkspaceRole,
} from "@/lib/types";
import {
  formatShortDate,
  getPriorityBadgeClass,
  getStatusBadgeClass,
  isTaskOverdue,
} from "@/lib/utils";

interface ExtractedDraft {
  selected: boolean;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  assigned_responsibility: string;
  due_date: string;
  due_date_text: string | null;
  deliverable: string;
  confidence_note: string;
}

export function TasksClient({
  openExtractDefault = false,
  userRole = "Admin",
  currentUserName = "Workspace Member",
}: {
  openExtractDefault?: boolean;
  userRole?: WorkspaceRole;
  currentUserName?: string;
}) {
  const { toast, confirm } = useApp();
  const canManageProjects = userRole === "Admin" || userRole === "Project Lead";
  const canAssignTasks = userRole === "Admin" || userRole === "Project Lead";

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"all_tasks" | "my_tasks" | "all_projects">(
    "all_tasks"
  );
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [selectedProjectFilter, setSelectedProjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"due" | "priority" | "created">("due");

  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  // Create Project Modal/Panel
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [projectForm, setProjectForm] = useState({
    name: "",
    description: "",
    related_event_id: "",
    event_type: "Workshop",
    lead_name: currentUserName,
    start_date: "",
    end_date: "",
  });

  // Create Task Form
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    project_id: "",
    related_event_id: "",
    phase: "",
    assigned_team_name: "",
    assigned_responsibility: "",
    priority: "Medium" as TaskPriority,
    start_date: "",
    due_date: "",
    relative_deadline_guidance: "",
    deliverable: "",
    approval_required: false,
    is_recurring_weekly: false,
  });

  // AI Task Extraction
  const [showExtract, setShowExtract] = useState(openExtractDefault);
  const [sourceText, setSourceText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractSummary, setExtractSummary] = useState<string | null>(null);
  const [proposedTasks, setProposedTasks] = useState<ExtractedDraft[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, tRes, eRes, teamRes] = await Promise.all([
        fetch("/api/projects"),
        fetch("/api/tasks"),
        fetch("/api/events"),
        fetch("/api/team"),
      ]);
      const [pJson, tJson, eJson, teamJson] = await Promise.all([
        pRes.json(),
        tRes.json(),
        eRes.json(),
        teamRes.json(),
      ]);
      setProjects(pJson.projects ?? []);
      setTasks(tJson.tasks ?? []);
      setEvents(eJson.events ?? []);
      setMembers(teamJson.members ?? []);
      setTeams(teamJson.teams ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const drawerTask = useMemo(
    () => tasks.find((t) => t.id === drawerTaskId) ?? null,
    [tasks, drawerTaskId]
  );

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = {
      Urgent: 0,
      High: 1,
      Medium: 2,
      Low: 3,
    };

    return tasks
      .filter((t) => {
        if (activeTab === "my_tasks") {
          const isMine =
            t.assigned_responsibility === currentUserName ||
            t.collaborator_names.includes(currentUserName);
          if (!isMine) return false;
        }
        if (selectedProjectFilter !== "ALL" && t.project_id !== selectedProjectFilter) {
          return false;
        }
        if (statusFilter === "OPEN") {
          if (t.status === "Completed" || t.status === "Not Applicable") return false;
        } else if (statusFilter === "OVERDUE") {
          if (!isTaskOverdue(t)) return false;
        } else if (statusFilter !== "ALL" && t.status !== statusFilter) {
          return false;
        }
        if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;

        if (search.trim()) {
          const q = search.toLowerCase();
          const hit =
            t.title.toLowerCase().includes(q) ||
            (t.description || "").toLowerCase().includes(q) ||
            (t.phase || "").toLowerCase().includes(q) ||
            (t.assigned_responsibility || "").toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "priority") {
          return priorityRank[a.priority] - priorityRank[b.priority];
        }
        if (sortBy === "due") {
          if (!a.due_date && !b.due_date) return 0;
          if (!a.due_date) return 1;
          if (!b.due_date) return -1;
          return a.due_date.localeCompare(b.due_date);
        }
        return b.created_at.localeCompare(a.created_at);
      });
  }, [
    tasks,
    activeTab,
    currentUserName,
    selectedProjectFilter,
    statusFilter,
    priorityFilter,
    search,
    sortBy,
  ]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: projectForm.name,
        description: projectForm.description || null,
        related_event_id: projectForm.related_event_id || null,
        event_type: projectForm.event_type,
        lead_name: projectForm.lead_name || currentUserName,
        start_date: projectForm.start_date || null,
        end_date: projectForm.end_date || null,
        status: "Active",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Create project failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Project created", variant: "success" });
    setShowCreateProject(false);
    setProjectForm({
      name: "",
      description: "",
      related_event_id: "",
      event_type: "Workshop",
      lead_name: currentUserName,
      start_date: "",
      end_date: "",
    });
    loadAll();
  };

  const handleDeleteProject = async (project: ProjectRecord) => {
    const ok = await confirm({
      title: "Delete project?",
      description: `Remove "${project.name}"? Linked tasks will remain in General Operations.`,
      confirmLabel: "Delete Project",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Delete project failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Project removed", variant: "success" });
    if (selectedProjectFilter === project.id) setSelectedProjectFilter("ALL");
    loadAll();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const owner = members.find(
      (m) => m.display_name === taskForm.assigned_responsibility
    );
    const team = teams.find((t) => t.name === taskForm.assigned_team_name);
    const proj = projects.find((p) => p.id === taskForm.project_id);

    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: taskForm.title,
        description: taskForm.description || null,
        project_id: taskForm.project_id || null,
        related_event_id:
          taskForm.related_event_id || proj?.related_event_id || null,
        phase: taskForm.phase || null,
        assigned_team_id: team?.id ?? null,
        assigned_team_name: taskForm.assigned_team_name || null,
        accountable_owner_id: owner?.id ?? null,
        assigned_responsibility: taskForm.assigned_responsibility || null,
        priority: taskForm.priority,
        start_date: taskForm.start_date || null,
        due_date: taskForm.due_date || null,
        relative_deadline_guidance: taskForm.relative_deadline_guidance || null,
        deliverable: taskForm.deliverable || null,
        approval_required: taskForm.approval_required,
        is_recurring_weekly: taskForm.is_recurring_weekly,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Create task failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Task created", variant: "success" });
    setShowCreateTask(false);
    setTaskForm({
      title: "",
      description: "",
      project_id: "",
      related_event_id: "",
      phase: "",
      assigned_team_name: "",
      assigned_responsibility: "",
      priority: "Medium",
      start_date: "",
      due_date: "",
      relative_deadline_guidance: "",
      deliverable: "",
      approval_required: false,
      is_recurring_weekly: false,
    });
    loadAll();
  };

  const handleStatusChange = async (task: TaskRecord, status: TaskStatus) => {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Cannot move task", description: json.error, variant: "error" });
      return;
    }
    loadAll();
  };

  const handleAddSubtask = async (parentTask: TaskRecord, title: string) => {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        parent_task_id: parentTask.id,
        project_id: parentTask.project_id,
        related_event_id: parentTask.related_event_id,
        phase: parentTask.phase,
        category: parentTask.category,
        priority: parentTask.priority,
      }),
    });
    if (!res.ok) {
      const json = await res.json();
      toast({ title: "Subtask failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Subtask added", variant: "success" });
    loadAll();
  };

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtracting(true);
    setExtractError(null);
    try {
      const res = await fetch("/api/ai/task-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExtractError(data.message || data.error || "Unable to extract tasks.");
        return;
      }
      setExtractSummary(data.extraction.summary);
      setProposedTasks(
        data.extraction.proposed_tasks.map(
          (t: {
            title: string;
            description: string;
            category: string;
            priority: TaskPriority;
            assigned_responsibility: string | null;
            due_date_text: string | null;
            due_date_iso: string | null;
            deliverable?: string | null;
            confidence_note: string;
          }) => ({
            selected: true,
            title: t.title,
            description: t.description,
            category: t.category,
            priority: t.priority,
            assigned_responsibility: t.assigned_responsibility || "",
            due_date: t.due_date_iso || "",
            due_date_text: t.due_date_text,
            deliverable: t.deliverable || "",
            confidence_note: t.confidence_note,
          })
        )
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveExtracted = async () => {
    const selected = proposedTasks.filter((t) => t.selected && t.title.trim());
    if (selected.length === 0) return;
    setSavingBatch(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionType: "ai_tasks_extracted",
          tasks: selected.map((t) => ({
            title: t.title,
            description: t.description,
            category: t.category || "Operations",
            project_id: selectedProjectFilter !== "ALL" ? selectedProjectFilter : null,
            priority: t.priority,
            assigned_responsibility: t.assigned_responsibility.trim() || null,
            due_date: t.due_date.trim() || null,
            relative_deadline_guidance: t.due_date_text || null,
            deliverable: t.deliverable.trim() || null,
            creation_source: "AI Task Extraction",
            data_classification: "AI Generated",
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Save failed", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: `Saved ${json.tasks.length} extracted tasks`,
        variant: "success",
      });
      setProposedTasks([]);
      setExtractSummary(null);
      setSourceText("");
      setShowExtract(false);
      loadAll();
    } finally {
      setSavingBatch(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[8px] border border-border bg-card p-1">
          {(
            [
              ["all_tasks", "All Tasks"],
              ["my_tasks", "My Tasks"],
              ["all_projects", `All Projects (${projects.length})`],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === tab
                  ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowExtract((v) => !v)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Task Extractor
          </Button>
          {canManageProjects && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowCreateProject((v) => !v)}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              New Project
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => setShowCreateTask((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </Button>
        </div>
      </div>

      {/* AI Task Extraction Review Panel */}
      {showExtract && (
        <Card className="border-[#DCC4AA] dark:border-[#543E30]">
          <CardHeader>
            <h2 className="text-[16px] font-semibold">
              AI Task Extraction from Notes & Discussions
            </h2>
            <p className="text-xs text-muted-foreground">
              Paste meeting notes, WhatsApp/planning threads, or messages. Missing owners and dates remain unset until you confirm them.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {extractError && <AIUnavailableBanner message={extractError} />}
            <form onSubmit={handleExtract} className="space-y-3">
              <Textarea
                rows={4}
                required
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Paste planning notes or messages here..."
              />
              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" disabled={extracting}>
                  <Sparkles className="h-3.5 w-3.5" />
                  {extracting ? "Extracting..." : "Extract Proposed Tasks"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowExtract(false)}
                >
                  Close
                </Button>
              </div>
            </form>

            {proposedTasks.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">
                    Review Extracted Tasks ({proposedTasks.filter((t) => t.selected).length} selected)
                  </p>
                  {extractSummary && (
                    <span className="text-xs text-muted-foreground">{extractSummary}</span>
                  )}
                </div>
                <div className="space-y-2.5">
                  {proposedTasks.map((draft, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-[8px] border border-border bg-background/50 p-3 sm:grid-cols-12"
                    >
                      <div className="flex items-start gap-2 sm:col-span-5">
                        <input
                          type="checkbox"
                          checked={draft.selected}
                          onChange={(e) =>
                            setProposedTasks((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, selected: e.target.checked } : d
                              )
                            )
                          }
                          className="mt-2"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <Input
                            value={draft.title}
                            onChange={(e) =>
                              setProposedTasks((prev) =>
                                prev.map((d, i) =>
                                  i === idx ? { ...d, title: e.target.value } : d
                                )
                              )
                            }
                          />
                          <p className="text-[11px] text-muted-foreground">
                            {draft.confidence_note}
                          </p>
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <Select
                          value={draft.priority}
                          onChange={(e) =>
                            setProposedTasks((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? { ...d, priority: e.target.value as TaskPriority }
                                  : d
                              )
                            )
                          }
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          value={draft.assigned_responsibility}
                          placeholder="Owner (leave blank if unknown)"
                          onChange={(e) =>
                            setProposedTasks((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? { ...d, assigned_responsibility: e.target.value }
                                  : d
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="date"
                          value={draft.due_date}
                          onChange={(e) =>
                            setProposedTasks((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, due_date: e.target.value } : d
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingBatch}
                  onClick={handleSaveExtracted}
                >
                  {savingBatch ? "Saving..." : "Approve & Save Selected Tasks"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create Project Panel */}
      {showCreateProject && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">Create Project</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProject} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Project Name *</label>
                <Input
                  required
                  value={projectForm.name}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, name: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Related Event</label>
                <Select
                  value={projectForm.related_event_id}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, related_event_id: e.target.value })
                  }
                >
                  <option value="">Standalone Project</option>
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
                <label className="mb-1 block text-xs font-medium">Project Lead</label>
                <Select
                  value={projectForm.lead_name}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, lead_name: e.target.value })
                  }
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.display_name}>
                      {m.display_name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Start Date</label>
                <Input
                  type="date"
                  value={projectForm.start_date}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, start_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">End Date</label>
                <Input
                  type="date"
                  value={projectForm.end_date}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, end_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Event Type</label>
                <Select
                  value={projectForm.event_type}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, event_type: e.target.value })
                  }
                >
                  <option value="Workshop">Workshop</option>
                  <option value="Talk">Talk</option>
                  <option value="Community Event">Community Event</option>
                  <option value="One-day Event">One-day Event</option>
                  <option value="Hackathon">Hackathon</option>
                </Select>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium">Description</label>
                <Input
                  value={projectForm.description}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, description: e.target.value })
                  }
                />
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" size="sm">
                  Save Project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowCreateProject(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Create Task Panel */}
      {showCreateTask && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">Create Task</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateTask} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Task Title *</label>
                <Input
                  required
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Related Project</label>
                <Select
                  value={taskForm.project_id}
                  onChange={(e) => setTaskForm({ ...taskForm, project_id: e.target.value })}
                >
                  <option value="">General Operations</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Phase / Task Group</label>
                <Input
                  value={taskForm.phase}
                  onChange={(e) => setTaskForm({ ...taskForm, phase: e.target.value })}
                  placeholder="e.g. Venue and logistics"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Accountable Owner</label>
                <Select
                  disabled={!canAssignTasks}
                  value={taskForm.assigned_responsibility}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, assigned_responsibility: e.target.value })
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
                <label className="mb-1 block text-xs font-medium">Assigned Team</label>
                <Select
                  value={taskForm.assigned_team_name}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, assigned_team_name: e.target.value })
                  }
                >
                  <option value="">None</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Priority</label>
                <Select
                  value={taskForm.priority}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })
                  }
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Due Date</label>
                <Input
                  type="date"
                  value={taskForm.due_date}
                  onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Expected Deliverable</label>
                <Input
                  value={taskForm.deliverable}
                  onChange={(e) => setTaskForm({ ...taskForm, deliverable: e.target.value })}
                  placeholder="e.g. Confirmed venue email"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Relative Guidance</label>
                <Input
                  value={taskForm.relative_deadline_guidance}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, relative_deadline_guidance: e.target.value })
                  }
                  placeholder="e.g. 3 days before event"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={taskForm.approval_required}
                    onChange={(e) =>
                      setTaskForm({ ...taskForm, approval_required: e.target.checked })
                    }
                  />
                  Requires approval sign-off before completion
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={taskForm.is_recurring_weekly}
                    onChange={(e) =>
                      setTaskForm({ ...taskForm, is_recurring_weekly: e.target.checked })
                    }
                  />
                  Recurring weekly task
                </label>
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" size="sm">
                  Create Task
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowCreateTask(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ALL PROJECTS VIEW */}
      {activeTab === "all_projects" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState
                title="No projects created yet"
                description="Create a project manually or generate one from the Template Library."
                action={
                  <Link href="/templates">
                    <Button size="sm">Browse Templates</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            projects.map((p) => {
              const pTasks = tasks.filter((t) => t.project_id === p.id);
              const applicableCount = pTasks.filter(
                (t) => t.status !== "Not Applicable"
              ).length;
              const completedCount = pTasks.filter(
                (t) => t.status === "Completed"
              ).length;
              return (
                <Card key={p.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-semibold text-foreground">
                        {p.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Lead: {p.lead_name || "Unassigned"} ·{" "}
                        {p.event_type || "General"}
                      </p>
                    </div>
                    <Badge className={getStatusBadgeClass(p.status)}>{p.status}</Badge>
                  </div>
                  {p.description && (
                    <p className="mt-2 text-xs text-muted-foreground">{p.description}</p>
                  )}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Progress ({completedCount}/{applicableCount} applicable tasks)
                      </span>
                      <span className="font-semibold tabular-nums">{p.progress}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-[#382820] dark:bg-[#B8C5AD]"
                        style={{ width: `${p.progress}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {p.start_date ? formatShortDate(p.start_date) : "Start TBD"} —{" "}
                      {p.end_date ? formatShortDate(p.end_date) : "End TBD"}
                    </span>
                    <div className="flex items-center gap-2">
                      {canManageProjects && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => handleDeleteProject(p)}
                          className="text-muted-foreground hover:bg-[#F6E5DE] hover:text-[#5C2A1E] dark:hover:bg-[#3D221C] dark:hover:text-[#F2C9BC]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedProjectFilter(p.id);
                          setActiveTab("all_tasks");
                        }}
                      >
                        Open Tasks
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : (
        /* TASKS WORKSPACE (ALL TASKS / MY TASKS -> TABLE & KANBAN) */
        <Card>
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-60">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks, phases, owners..."
                  className="pl-9"
                />
              </div>

              <Select
                value={selectedProjectFilter}
                onChange={(e) => setSelectedProjectFilter(e.target.value)}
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
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-40"
              >
                <option value="OPEN">Open Tasks</option>
                <option value="OVERDUE">Overdue Only</option>
                <option value="ALL">All Statuses</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>

              <Select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-36"
              >
                <option value="ALL">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </Select>

              <Select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "due" | "priority" | "created")
                }
                className="w-36"
              >
                <option value="due">Sort: Due Date</option>
                <option value="priority">Sort: Priority</option>
                <option value="created">Sort: Newest</option>
              </Select>
            </div>

            <div className="inline-flex self-start rounded-[8px] border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                  viewMode === "table"
                    ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                  viewMode === "kanban"
                    ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" /> Kanban
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {filteredTasks.length === 0 ? (
              <EmptyState
                title="No tasks match your filters"
                description="Create a task, apply a template, or clear your current filters."
              />
            ) : viewMode === "table" ? (
              <div className="overflow-x-auto rounded-[8px] border border-border">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5">Task & Phase</th>
                      <th className="px-3.5 py-2.5">Owner & Team</th>
                      <th className="px-3.5 py-2.5">Priority</th>
                      <th className="px-3.5 py-2.5">Due Date</th>
                      <th className="px-3.5 py-2.5">Deliverable</th>
                      <th className="px-3.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredTasks.map((t) => {
                      const overdue = isTaskOverdue(t);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => setDrawerTaskId(t.id)}
                          className="cursor-pointer hover:bg-muted/30"
                        >
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-foreground">{t.title}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {t.project_name || t.category}
                              {t.phase ? ` · ${t.phase}` : ""}
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs">
                            <p>{t.assigned_responsibility || "Unassigned"}</p>
                            {t.assigned_team_name && (
                              <p className="text-[11px] text-muted-foreground">
                                {t.assigned_team_name}
                              </p>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge className={getPriorityBadgeClass(t.priority)}>
                              {t.priority}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs tabular-nums">
                            <div className="flex flex-col gap-1">
                              <span>
                                {t.due_date
                                  ? formatShortDate(t.due_date)
                                  : t.relative_deadline_guidance || "Unset"}
                              </span>
                              {overdue && (
                                <Badge className="w-fit border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]">
                                  <AlertTriangle className="h-3 w-3" /> Overdue
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-muted-foreground">
                            {t.deliverable ? (
                              <span
                                className={
                                  t.deliverable_confirmed
                                    ? "font-medium text-[#283322]"
                                    : ""
                                }
                              >
                                {t.deliverable_confirmed ? "✓ " : ""}
                                {t.deliverable}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td
                            className="px-3.5 py-2.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Select
                              value={t.status}
                              onChange={(e) =>
                                handleStatusChange(t, e.target.value as TaskStatus)
                              }
                              className="w-40 py-1 text-xs"
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </Select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Drag-and-Drop 7-Column Kanban Board */
              <div className="flex gap-3 overflow-x-auto pb-2">
                {TASK_STATUSES.map((colStatus) => {
                  const colTasks = filteredTasks.filter((t) => t.status === colStatus);
                  return (
                    <div
                      key={colStatus}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (!draggedTaskId) return;
                        const t = tasks.find((item) => item.id === draggedTaskId);
                        setDraggedTaskId(null);
                        if (t && t.status !== colStatus) {
                          handleStatusChange(t, colStatus);
                        }
                      }}
                      className="flex min-h-[340px] w-64 shrink-0 flex-col rounded-[10px] border border-border bg-background/60 p-3"
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <Badge className={getStatusBadgeClass(colStatus)}>
                          {colStatus}
                        </Badge>
                        <span className="text-xs font-semibold text-muted-foreground">
                          {colTasks.length}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {colTasks.map((t) => {
                          const overdue = isTaskOverdue(t);
                          return (
                            <div
                              key={t.id}
                              draggable
                              onDragStart={() => setDraggedTaskId(t.id)}
                              onClick={() => setDrawerTaskId(t.id)}
                              className="cursor-pointer rounded-[8px] border border-border bg-card p-3 shadow-sm transition-colors hover:border-[#795548]"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <Badge className={getPriorityBadgeClass(t.priority)}>
                                  {t.priority}
                                </Badge>
                                {overdue && (
                                  <Badge className="border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]">
                                    Overdue
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-2 text-xs font-semibold text-foreground">
                                {t.title}
                              </p>
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {t.assigned_responsibility || "Unassigned"}
                              </p>
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {t.due_date
                                  ? formatShortDate(t.due_date)
                                  : t.relative_deadline_guidance || "Date unset"}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {drawerTask && (
        <TaskDetailDrawer
          task={drawerTask}
          allTasks={tasks}
          members={members}
          teams={teams}
          userRole={userRole}
          currentUserName={currentUserName}
          onClose={() => setDrawerTaskId(null)}
          onUpdated={loadAll}
          onAddSubtask={handleAddSubtask}
        />
      )}
    </div>
  );
}
