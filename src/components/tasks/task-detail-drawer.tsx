"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  MessageSquare,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import {
  TASK_STATUSES,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type TeamRecord,
  type WorkspaceMemberRecord,
  type WorkspaceRole,
} from "@/lib/types";
import {
  formatDateTime,
  getPriorityBadgeClass,
  getStatusBadgeClass,
  isTaskOverdue,
} from "@/lib/utils";

export function TaskDetailDrawer({
  task,
  allTasks,
  members,
  teams,
  userRole,
  currentUserName,
  onClose,
  onUpdated,
  onAddSubtask,
}: {
  task: TaskRecord;
  allTasks: TaskRecord[];
  members: WorkspaceMemberRecord[];
  teams: TeamRecord[];
  userRole: WorkspaceRole;
  currentUserName: string;
  onClose: () => void;
  onUpdated: () => void;
  onAddSubtask: (parentTask: TaskRecord, title: string) => Promise<void>;
}) {
  const { toast, confirm } = useApp();
  const canAssign = userRole === "Admin" || userRole === "Project Lead";
  const canApprove = userRole === "Admin" || userRole === "Project Lead";

  const [commentBody, setCommentBody] = useState("");
  const [attLabel, setAttLabel] = useState("");
  const [attUrl, setAttUrl] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const subtasks = allTasks.filter((t) => t.parent_task_id === task.id);
  const candidateDeps = allTasks.filter(
    (t) => t.id !== task.id && t.parent_task_id !== task.id
  );
  const overdue = isTaskOverdue(task);

  const patchTask = async (patch: Partial<TaskRecord>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Action blocked", description: json.error, variant: "error" });
        return;
      }
      toast({ title: "Task updated", variant: "success" });
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_comment", body: commentBody.trim() }),
    });
    if (res.ok) {
      setCommentBody("");
      onUpdated();
    }
  };

  const handleAttachment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attLabel.trim() || !attUrl.trim()) return;
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_attachment",
        label: attLabel.trim(),
        url: attUrl.trim(),
      }),
    });
    if (res.ok) {
      setAttLabel("");
      setAttUrl("");
      onUpdated();
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete Task",
      description: `Delete "${task.title}"? Subtasks will also be removed.`,
      confirmLabel: "Delete Task",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json();
      toast({ title: "Delete failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Task deleted", variant: "info" });
    onClose();
    onUpdated();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#382820]/40">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={getStatusBadgeClass(task.status)}>{task.status}</Badge>
              <Badge className={getPriorityBadgeClass(task.priority)}>{task.priority}</Badge>
              {overdue && (
                <Badge className="border-[#DDB6A5] bg-[#F6E5DE] text-[#5C2A1E]">
                  <AlertTriangle className="h-3 w-3" /> Overdue
                </Badge>
              )}
              {task.is_recurring_weekly && (
                <Badge className="border-[#B8C5AD] bg-[#E8EFE2] text-[#283322]">
                  Weekly Routine
                </Badge>
              )}
            </div>
            <h2 className="mt-2 font-editorial text-lg font-medium text-foreground">
              {task.title}
            </h2>
            {task.phase && (
              <p className="text-xs text-muted-foreground">Phase: {task.phase}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close task drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[13px]">
          {task.description && (
            <div className="rounded-[8px] border border-border bg-background/50 p-3 text-xs leading-relaxed">
              {task.description}
            </div>
          )}

          {/* Core Status, Priority, Dates */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <Select
                disabled={saving}
                value={task.status}
                onChange={(e) => patchTask({ status: e.target.value as TaskStatus })}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <Select
                disabled={saving}
                value={task.priority}
                onChange={(e) => patchTask({ priority: e.target.value as TaskPriority })}
              >
                {(["Low", "Medium", "High", "Urgent"] as TaskPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Accountable Owner (1 per task)</label>
              <Select
                disabled={!canAssign || saving}
                value={task.assigned_responsibility || ""}
                onChange={(e) => {
                  const member = members.find((m) => m.display_name === e.target.value);
                  patchTask({
                    assigned_responsibility: e.target.value || null,
                    accountable_owner_id: member?.id ?? null,
                  });
                }}
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.display_name}>
                    {m.display_name} ({m.role})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Assigned Team</label>
              <Select
                disabled={!canAssign || saving}
                value={task.assigned_team_name || ""}
                onChange={(e) => {
                  const team = teams.find((t) => t.name === e.target.value);
                  patchTask({
                    assigned_team_name: e.target.value || null,
                    assigned_team_id: team?.id ?? null,
                  });
                }}
              >
                <option value="">No team assigned</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Start Date</label>
              <Input
                type="date"
                value={task.start_date || ""}
                onChange={(e) => patchTask({ start_date: e.target.value || null })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Due Date {task.relative_deadline_guidance ? `(${task.relative_deadline_guidance})` : ""}
              </label>
              <Input
                type="date"
                value={task.due_date || ""}
                onChange={(e) => patchTask({ due_date: e.target.value || null })}
              />
            </div>
          </div>

          {/* Collaborators */}
          <div>
            <label className="mb-1 block text-xs font-medium">Additional Collaborators</label>
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => {
                const selected = task.collaborator_names.includes(m.display_name);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!canAssign || saving}
                    onClick={() => {
                      const nextNames = selected
                        ? task.collaborator_names.filter((n) => n !== m.display_name)
                        : [...task.collaborator_names, m.display_name];
                      patchTask({ collaborator_names: nextNames });
                    }}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      selected
                        ? "border-[#795548] bg-[#382820] text-[#FFFCF6]"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.display_name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deliverable & Approval Gate */}
          <div className="space-y-2.5 rounded-[10px] border border-border bg-background/50 p-3.5">
            <p className="text-xs font-semibold">Deliverable & Approval Gate</p>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                Expected deliverable: <strong className="text-foreground">{task.deliverable || "None specified"}</strong>
              </span>
            </div>
            {task.deliverable && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={task.deliverable_confirmed}
                  onChange={(e) =>
                    patchTask({ deliverable_confirmed: e.target.checked })
                  }
                />
                Confirm deliverable / evidence is complete
              </label>
            )}
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={task.approval_required}
                onChange={(e) => patchTask({ approval_required: e.target.checked })}
              />
              Requires Admin / Project Lead approval before completion
            </label>
            {task.approval_required && (
              <div className="flex items-center justify-between gap-2 pt-1">
                {task.approved_by ? (
                  <Badge className="border-[#B8C5AD] bg-[#E8EFE2] text-[#283322]">
                    <ShieldCheck className="h-3 w-3" /> Approved by {task.approved_by}
                  </Badge>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!canApprove || saving}
                    onClick={() =>
                      patchTask({
                        approved_by: currentUserName,
                        approved_at: new Date().toISOString(),
                      })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Record Approval Sign-off
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Dependencies */}
          <div className="space-y-2 rounded-[10px] border border-border p-3.5">
            <p className="text-xs font-semibold">
              Blocking Dependencies ({task.dependency_ids.length})
            </p>
            <p className="text-[11px] text-muted-foreground">
              Tasks selected below must be Completed or Not Applicable before this task can finish.
            </p>
            <div className="max-h-32 space-y-1 overflow-y-auto">
              {candidateDeps.slice(0, 25).map((dep) => {
                const checked = task.dependency_ids.includes(dep.id);
                return (
                  <label key={dep.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...task.dependency_ids, dep.id]
                          : task.dependency_ids.filter((id) => id !== dep.id);
                        patchTask({ dependency_ids: next });
                      }}
                    />
                    <span className="truncate">{dep.title}</span>
                    <Badge className={getStatusBadgeClass(dep.status)}>{dep.status}</Badge>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Subtasks */}
          <div className="space-y-2 rounded-[10px] border border-border p-3.5">
            <p className="text-xs font-semibold">Subtasks ({subtasks.length})</p>
            {subtasks.length > 0 && (
              <ul className="space-y-1">
                {subtasks.map((st) => (
                  <li key={st.id} className="flex items-center justify-between text-xs">
                    <span>{st.title}</span>
                    <Badge className={getStatusBadgeClass(st.status)}>{st.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input
                value={subtaskTitle}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                placeholder="Add subtask title..."
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (!subtaskTitle.trim()) return;
                  await onAddSubtask(task, subtaskTitle.trim());
                  setSubtaskTitle("");
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
          </div>

          {/* Attachment Links */}
          <div className="space-y-2 rounded-[10px] border border-border p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <Link2 className="h-3.5 w-3.5" /> Attachment Links ({(task.attachments ?? []).length})
            </p>
            {(task.attachments ?? []).map((att) => (
              <a
                key={att.id}
                href={att.url}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-xs text-[#795548] underline dark:text-[#DCC4AA]"
              >
                {att.label} — {att.url}
              </a>
            ))}
            <form onSubmit={handleAttachment} className="flex flex-wrap gap-2">
              <Input
                value={attLabel}
                onChange={(e) => setAttLabel(e.target.value)}
                placeholder="Label (e.g. Drive folder)"
                className="flex-1"
              />
              <Input
                value={attUrl}
                onChange={(e) => setAttUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1"
              />
              <Button type="submit" size="sm" variant="outline">
                Link
              </Button>
            </form>
          </div>

          {/* Comments */}
          <div className="space-y-2.5 rounded-[10px] border border-border p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <MessageSquare className="h-3.5 w-3.5" /> Comments ({(task.comments ?? []).length})
            </p>
            <div className="space-y-2">
              {(task.comments ?? []).map((c) => (
                <div key={c.id} className="rounded-[8px] bg-muted/40 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground">{c.author_name}</span>
                    <span>{formatDateTime(c.created_at)}</span>
                  </div>
                  <p className="mt-1">{c.body}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleComment} className="space-y-2">
              <Textarea
                rows={2}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add an operational update or comment..."
              />
              <Button type="submit" size="sm" variant="secondary">
                Post Comment
              </Button>
            </form>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border px-5 py-3">
          <Button type="button" size="sm" variant="danger" onClick={handleDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Delete Task
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
