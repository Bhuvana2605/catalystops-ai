"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  FolderKanban,
  Lock,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { TemplateBuilderModal } from "@/components/templates/template-builder-modal";
import { UseTemplateWizard } from "@/components/templates/use-template-wizard";
import {
  AIUnavailableBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import type {
  EventRecord,
  ProjectRecord,
  TaskRecord,
  TemplateRecord,
  WorkspaceMemberRecord,
  WorkspaceRole,
} from "@/lib/types";

export function TemplatesClient({
  userRole = "Admin",
  currentUserName = "Workspace Member",
}: {
  userRole?: WorkspaceRole;
  currentUserName?: string;
}) {
  const { toast, confirm } = useApp();
  const canApply = userRole === "Admin" || userRole === "Project Lead";

  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [wizardTemplate, setWizardTemplate] = useState<TemplateRecord | null>(null);
  const [builderState, setBuilderState] = useState<{
    open: boolean;
    initial?: Partial<TemplateRecord> | null;
    isEditing?: boolean;
  }>({ open: false });

  // Save Project as Template
  const [showFromProject, setShowFromProject] = useState(false);
  const [sourceProjectId, setSourceProjectId] = useState("");
  const [fromProjectName, setFromProjectName] = useState("");

  // AI Template Generator
  const [showAiGen, setShowAiGen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiEventType, setAiEventType] = useState("Workshop");
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, evtRes, projRes, tskRes, teamRes] = await Promise.all([
        fetch("/api/templates"),
        fetch("/api/events"),
        fetch("/api/projects"),
        fetch("/api/tasks"),
        fetch("/api/team"),
      ]);
      const [tplJ, evtJ, projJ, tskJ, teamJ] = await Promise.all([
        tplRes.json(),
        evtRes.json(),
        projRes.json(),
        tskRes.json(),
        teamRes.json(),
      ]);
      setTemplates(tplJ.templates ?? []);
      setEvents(evtJ.events ?? []);
      setProjects(projJ.projects ?? []);
      setTasks(tskJ.tasks ?? []);
      setMembers(teamJ.members ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDuplicate = async (tpl: TemplateRecord) => {
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "duplicate",
        sourceTemplateId: tpl.id,
        name: `${tpl.name} (Custom Copy)`,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Duplicate failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Template duplicated for customisation", variant: "success" });
    loadAll();
  };

  const handleSaveFromProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceProjectId) return;
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_from_project",
        projectId: sourceProjectId,
        name: fromProjectName,
        is_shared: userRole === "Admin" || userRole === "Project Lead",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Save failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Saved project as reusable template", variant: "success" });
    setShowFromProject(false);
    setFromProjectName("");
    loadAll();
  };

  const handleDeleteCustom = async (tpl: TemplateRecord) => {
    const ok = await confirm({
      title: "Delete Custom Template",
      description: `Delete "${tpl.name}"? Existing projects created from it will not be affected.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/templates/${tpl.id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json();
      toast({ title: "Delete failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Custom template deleted", variant: "info" });
    loadAll();
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/template-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt, eventType: aiEventType }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAiError(json.message || json.error || "Unable to generate template.");
        return;
      }
      const p = json.proposedTemplate;
      setShowAiGen(false);
      // Require review and approval in the builder before saving!
      setBuilderState({
        open: true,
        isEditing: false,
        initial: {
          name: p.name,
          description: p.description,
          category: p.category,
          applicable_event_types: p.applicable_event_types,
          owner_placeholders: p.owner_placeholders,
          completion_rules: p.completion_rules,
          is_ai_generated: true,
          phases: p.phases.map(
            (
              ph: {
                name: string;
                tasks: Array<{
                  title: string;
                  description: string;
                  default_owner_placeholder: string;
                  relative_deadline_guidance: string;
                  relative_offset_days: number | null;
                  anchor_type: "event_start" | "event_end" | "registration_open" | "registration_close" | "submission_deadline" | "manual";
                  deliverable: string | null;
                  default_priority: "Low" | "Medium" | "High" | "Urgent";
                  is_optional: boolean;
                  is_recurring_weekly: boolean;
                }>;
              },
              idx: number
            ) => ({
              id: `ai-ph-${idx + 1}`,
              name: ph.name,
              section_group: ph.name,
              sort_order: idx + 1,
              tasks: ph.tasks.map((tk, tIdx) => ({
                ...tk,
                id: `ai-tk-${idx + 1}-${tIdx + 1}`,
                dependency_titles: [],
                applicable_event_types: p.applicable_event_types,
                platform_tag: null,
                completion_rule: null,
              })),
            })
          ),
        },
      });
      toast({
        title: "Proposed template ready for review",
        description: "Review and edit all phases and tasks before saving.",
        variant: "info",
      });
    } finally {
      setGenerating(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  const protectedTemplates = templates.filter((t) => t.is_protected);
  const customTemplates = templates.filter((t) => !t.is_protected);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {protectedTemplates.length} protected DevCatalyst reference templates ·{" "}
          {customTemplates.length} custom workspace/private templates
        </p>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowAiGen((v) => !v)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Template Generator
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowFromProject((v) => !v)}
          >
            <FolderKanban className="h-3.5 w-3.5" />
            Save Project as Template
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              setBuilderState({ open: true, initial: null, isEditing: false })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            New Custom Template
          </Button>
        </div>
      </div>

      {showAiGen && (
        <Card className="border-[#DCC4AA] dark:border-[#543E30]">
          <CardHeader>
            <h2 className="text-[16px] font-semibold">AI Template Generator</h2>
            <p className="text-xs text-muted-foreground">
              Describe an event or recurring workflow. You will review and approve the full template before saving.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {aiError && <AIUnavailableBanner message={aiError} />}
            <form onSubmit={handleAiGenerate} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Textarea
                    rows={3}
                    required
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="e.g. Monthly campus open-source contributor night with mentor check-in, repo issue triage, and post-event recap..."
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Event Type</label>
                  <Select
                    value={aiEventType}
                    onChange={(e) => setAiEventType(e.target.value)}
                  >
                    <option value="Workshop">Workshop</option>
                    <option value="Talk">Talk</option>
                    <option value="Community Event">Community Event</option>
                    <option value="One-day Event">One-day Event</option>
                    <option value="Hackathon">Hackathon</option>
                  </Select>
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={generating}>
                  <Sparkles className="h-3.5 w-3.5" />
                  {generating ? "Generating..." : "Generate Draft Template"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAiGen(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {showFromProject && (
        <Card>
          <CardHeader>
            <h2 className="text-[16px] font-semibold">Save Existing Project as Template</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveFromProject} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-medium">Source Project</label>
                <Select
                  required
                  value={sourceProjectId}
                  onChange={(e) => setSourceProjectId(e.target.value)}
                >
                  <option value="">Choose project...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-medium">New Template Name</label>
                <Input
                  required
                  value={fromProjectName}
                  onChange={(e) => setFromProjectName(e.target.value)}
                  placeholder="e.g. Standard Hands-on Workshop"
                />
              </div>
              <Button type="submit" size="sm">
                Save Template
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Official Protected Reference Templates */}
      <section className="space-y-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
          Official DevCatalyst Reference Templates (Protected)
        </h2>

        <div className="space-y-3">
          {protectedTemplates.map((tpl) => {
            const totalTasks = tpl.phases.reduce((s, p) => s + p.tasks.length, 0);
            const isExpanded = expandedId === tpl.id;

            return (
              <Card key={tpl.id}>
                <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold text-foreground">
                        {tpl.name}
                      </h3>
                      <Badge className="border-[#B8C5AD] bg-[#E8EFE2] text-[#283322]">
                        <Lock className="h-3 w-3" /> Protected v{tpl.template_version}
                      </Badge>
                      <Badge className="border-border bg-background text-muted-foreground">
                        {tpl.phases.length} phases · {totalTasks} tasks
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{tpl.description}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Source: <code>{tpl.original_source_document}</code> · Applicable to:{" "}
                      {tpl.applicable_event_types.join(", ")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : tpl.id)
                      }
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      Inspect
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDuplicate(tpl)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    {canApply && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setWizardTemplate(tpl)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Use Template
                      </Button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-border bg-background/40 p-5 text-xs">
                    {tpl.completion_rules.length > 0 && (
                      <div className="rounded-[8px] border border-border bg-card p-3">
                        <p className="font-semibold">Completion & Workflow Rules</p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                          {tpl.completion_rules.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {tpl.approval_procurement_items.length > 0 && (
                      <div className="rounded-[8px] border border-border bg-card p-3">
                        <p className="font-semibold">
                          Included Approval & Procurement Tracker ({tpl.approval_procurement_items.length} items)
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tpl.approval_procurement_items.map((row, idx) => (
                            <Badge key={idx} className="border-border bg-background">
                              {row.item}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-3 md:grid-cols-2">
                      {tpl.phases.map((ph) => (
                        <div
                          key={ph.id}
                          className="rounded-[8px] border border-border bg-card p-3"
                        >
                          <p className="font-semibold text-foreground">
                            {ph.name} ({ph.tasks.length})
                          </p>
                          <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                            {ph.tasks.map((tk) => (
                              <li key={tk.id} className="flex items-start justify-between gap-2">
                                <span>• {tk.title}</span>
                                <span className="shrink-0 text-[10px] text-[#795548] dark:text-[#DCC4AA]">
                                  {tk.default_owner_placeholder}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* Custom & Duplicated Templates */}
      {customTemplates.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Custom & Workspace Templates
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {customTemplates.map((tpl) => {
              const totalTasks = tpl.phases.reduce((s, p) => s + p.tasks.length, 0);
              return (
                <Card key={tpl.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold">{tpl.name}</h3>
                        <Badge className="border-border bg-background text-[10px]">
                          {tpl.is_shared ? "Shared" : "Private"}
                        </Badge>
                        {tpl.is_ai_generated && (
                          <Badge className="border-[#DCC4AA] bg-[#F4E9DC] text-[10px] text-[#46291E]">
                            AI Drafted
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {tpl.phases.length} phases · {totalTasks} tasks · {tpl.category}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canApply && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setWizardTemplate(tpl)}
                      >
                        <Play className="h-3.5 w-3.5" /> Use Template
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setBuilderState({
                          open: true,
                          initial: tpl,
                          isEditing: true,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteCustom(tpl)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#93000A]" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {wizardTemplate && (
        <UseTemplateWizard
          template={wizardTemplate}
          events={events}
          projects={projects}
          existingTasks={tasks}
          members={members}
          currentUserName={currentUserName}
          onClose={() => setWizardTemplate(null)}
          onApplied={loadAll}
        />
      )}

      {builderState.open && (
        <TemplateBuilderModal
          initialTemplate={builderState.initial}
          isEditingExisting={builderState.isEditing}
          userRole={userRole}
          onClose={() => setBuilderState({ open: false })}
          onSaved={loadAll}
        />
      )}
    </div>
  );
}
