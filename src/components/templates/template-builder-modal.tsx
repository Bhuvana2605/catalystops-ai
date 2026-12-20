"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import type {
  AnchorDateType,
  TaskPriority,
  TemplatePhaseDef,
  TemplateRecord,
  WorkspaceRole,
} from "@/lib/types";

export function TemplateBuilderModal({
  initialTemplate,
  isEditingExisting = false,
  userRole,
  onClose,
  onSaved,
}: {
  initialTemplate?: Partial<TemplateRecord> | null;
  isEditingExisting?: boolean;
  userRole: WorkspaceRole;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useApp();
  const canShare = userRole === "Admin" || userRole === "Project Lead";

  const [name, setName] = useState(initialTemplate?.name || "");
  const [description, setDescription] = useState(initialTemplate?.description || "");
  const [category, setCategory] = useState(
    initialTemplate?.category || "Custom Operations"
  );
  const [eventTypesText, setEventTypesText] = useState(
    (initialTemplate?.applicable_event_types || ["Workshop", "One-day Event"]).join(", ")
  );
  const [isShared, setIsShared] = useState(Boolean(initialTemplate?.is_shared));
  const [phases, setPhases] = useState<TemplatePhaseDef[]>(
    initialTemplate?.phases?.length
      ? initialTemplate.phases
      : [
          {
            id: "phase-1",
            name: "Planning & Setup",
            section_group: "Planning & Setup",
            sort_order: 1,
            tasks: [
              {
                id: "task-1",
                title: "Confirm event brief and date",
                description: "",
                default_owner_placeholder: "Person A",
                relative_deadline_guidance: "7 days before event",
                relative_offset_days: -7,
                anchor_type: "event_start",
                deliverable: "Approved brief",
                dependency_titles: [],
                default_priority: "High",
                is_optional: false,
                applicable_event_types: ["Workshop"],
                is_recurring_weekly: false,
                platform_tag: null,
                completion_rule: null,
              },
            ],
          },
        ]
  );
  const [saving, setSaving] = useState(false);

  const movePhase = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= phases.length) return;
    const next = [...phases];
    [next[idx], next[target]] = [next[target], next[idx]];
    setPhases(next.map((p, i) => ({ ...p, sort_order: i + 1 })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category: category.trim() || "Custom Operations",
        applicable_event_types: eventTypesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        is_shared: isShared && canShare,
        is_ai_generated: Boolean(initialTemplate?.is_ai_generated),
        phases,
      };

      const url =
        isEditingExisting && initialTemplate?.id
          ? `/api/templates/${initialTemplate.id}`
          : "/api/templates";
      const res = await fetch(url, {
        method: isEditingExisting ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Save failed", description: json.error, variant: "error" });
        return;
      }
      toast({ title: "Template saved", variant: "success" });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#382820]/45 p-4">
      <form
        onSubmit={handleSave}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-[12px] border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="font-editorial text-lg font-medium">
              {isEditingExisting ? "Edit Custom Template" : "Custom Template Builder"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Configure phases, tasks, placeholder roles, relative deadlines, and deliverables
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Template Name *</label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Category *</label>
              <Input
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Applicable Event Types (comma-separated)
              </label>
              <Input
                value={eventTypesText}
                onChange={(e) => setEventTypesText(e.target.value)}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={!canShare}
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
                />
                Share with workspace members {!canShare && "(Admin/Project Lead only)"}
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Description</label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Phases & Tasks ({phases.length})</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setPhases([
                    ...phases,
                    {
                      id: `ph-${crypto.randomUUID().slice(0, 6)}`,
                      name: `Phase ${phases.length + 1}`,
                      section_group: `Phase ${phases.length + 1}`,
                      sort_order: phases.length + 1,
                      tasks: [],
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Phase
              </Button>
            </div>

            {phases.map((ph, pIdx) => (
              <div key={ph.id} className="space-y-2.5 rounded-[10px] border border-border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Input
                    value={ph.name}
                    onChange={(e) =>
                      setPhases((prev) =>
                        prev.map((p, i) =>
                          i === pIdx ? { ...p, name: e.target.value } : p
                        )
                      )
                    }
                    className="max-w-xs font-semibold"
                  />
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => movePhase(pIdx, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => movePhase(pIdx, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setPhases((prev) =>
                          prev.map((p, i) =>
                            i === pIdx
                              ? {
                                  ...p,
                                  tasks: [
                                    ...p.tasks,
                                    {
                                      id: `tk-${crypto.randomUUID().slice(0, 6)}`,
                                      title: "New task",
                                      description: "",
                                      default_owner_placeholder: "Person A",
                                      relative_deadline_guidance: "Before event",
                                      relative_offset_days: null,
                                      anchor_type: "manual" as AnchorDateType,
                                      deliverable: null,
                                      dependency_titles: [],
                                      default_priority: "Medium" as TaskPriority,
                                      is_optional: false,
                                      applicable_event_types: ["Workshop"],
                                      is_recurring_weekly: false,
                                      platform_tag: null,
                                      completion_rule: null,
                                    },
                                  ],
                                }
                              : p
                          )
                        )
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> Task
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setPhases((prev) => prev.filter((_, i) => i !== pIdx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#93000A]" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {ph.tasks.map((tk, tIdx) => (
                    <div
                      key={tk.id}
                      className="grid items-center gap-2 rounded-[8px] bg-muted/40 p-2 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <Input
                          value={tk.title}
                          placeholder="Task title"
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((p, i) =>
                                i === pIdx
                                  ? {
                                      ...p,
                                      tasks: p.tasks.map((t, j) =>
                                        j === tIdx ? { ...t, title: e.target.value } : t
                                      ),
                                    }
                                  : p
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          value={tk.default_owner_placeholder}
                          placeholder="Role (Person A)"
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((p, i) =>
                                i === pIdx
                                  ? {
                                      ...p,
                                      tasks: p.tasks.map((t, j) =>
                                        j === tIdx
                                          ? {
                                              ...t,
                                              default_owner_placeholder: e.target.value,
                                            }
                                          : t
                                      ),
                                    }
                                  : p
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          value={tk.relative_deadline_guidance}
                          placeholder="Relative deadline"
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((p, i) =>
                                i === pIdx
                                  ? {
                                      ...p,
                                      tasks: p.tasks.map((t, j) =>
                                        j === tIdx
                                          ? {
                                              ...t,
                                              relative_deadline_guidance: e.target.value,
                                            }
                                          : t
                                      ),
                                    }
                                  : p
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Select
                          value={tk.default_priority}
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((p, i) =>
                                i === pIdx
                                  ? {
                                      ...p,
                                      tasks: p.tasks.map((t, j) =>
                                        j === tIdx
                                          ? {
                                              ...t,
                                              default_priority: e.target.value as TaskPriority,
                                            }
                                          : t
                                      ),
                                    }
                                  : p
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
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPhases((prev) =>
                              prev.map((p, i) =>
                                i === pIdx
                                  ? {
                                      ...p,
                                      tasks: p.tasks.filter((_, j) => j !== tIdx),
                                    }
                                  : p
                              )
                            )
                          }
                          className="p-1 text-muted-foreground hover:text-[#93000A]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-3.5">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={saving}>
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Template"}
          </Button>
        </div>
      </form>
    </div>
  );
}
