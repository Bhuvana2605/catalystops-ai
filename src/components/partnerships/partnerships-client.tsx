"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Copy,
  ExternalLink,
  Handshake,
  Lock,
  MailOpen,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  AIUnavailableBanner,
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
import { PIPELINE_STAGES, type PartnerRecord, type PipelineStage } from "@/lib/types";
import { displayOrUnavailable, getStatusBadgeClass } from "@/lib/utils";

interface PartnerAssistDraft {
  title: string;
  subject: string | null;
  content: string;
  recommended_cc: string[];
  suggested_next_steps: string[];
}

export function PartnershipsClient() {
  const { toast, confirm } = useApp();
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);

  const [selectedPartner, setSelectedPartner] = useState<PartnerRecord | null>(null);
  const [assistType, setAssistType] = useState<
    "outreach_draft" | "meeting_agenda" | "collaboration_proposal" | "follow_up_draft"
  >("outreach_draft");
  const [assistContext, setAssistContext] = useState("");
  const [assisting, setAssisting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [assistDraft, setAssistDraft] = useState<PartnerAssistDraft | null>(null);

  const [form, setForm] = useState({
    organisation_name: "",
    organisation_category: "Technology Partner",
    relationship_type: "Prospective Partner",
    website_url: "",
    collaboration_interest: "Workshops and speakers",
    pipeline_stage: "Potential partner" as PipelineStage,
    next_follow_up_date: "",
    assigned_responsibility: "",
    notes: "",
  });

  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/partners");
      const data = await res.json();
      setPartners(data.partners || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

  const filtered = useMemo(() => {
    return partners.filter((p) => {
      const matchesSearch =
        !search.trim() ||
        p.organisation_name.toLowerCase().includes(search.toLowerCase()) ||
        (p.notes || "").toLowerCase().includes(search.toLowerCase()) ||
        (p.collaboration_interest || "").toLowerCase().includes(search.toLowerCase());
      const matchesStage =
        stageFilter === "ALL" ||
        (stageFilter === "PUBLIC" && p.data_classification === "Public Verified") ||
        p.pipeline_stage === stageFilter;
      return matchesSearch && matchesStage;
    });
  }, [partners, search, stageFilter]);

  const workspacePartners = filtered.filter((p) => p.data_classification !== "Public Verified");
  const publicPartners = filtered.filter((p) => p.data_classification === "Public Verified");
  const allPublic = partners.filter((p) => p.data_classification === "Public Verified");
  const allSimulated = partners.filter((p) => p.data_classification !== "Public Verified");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/partners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        website_url: form.website_url || null,
        next_follow_up_date: form.next_follow_up_date || null,
        assigned_responsibility: form.assigned_responsibility || null,
        notes: form.notes || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: data.error, variant: "error" });
      return;
    }
    toast({ title: "Partner added to CRM", variant: "success" });
    setShowCreate(false);
    setForm({
      organisation_name: "",
      organisation_category: "Technology Partner",
      relationship_type: "Prospective Partner",
      website_url: "",
      collaboration_interest: "Workshops and speakers",
      pipeline_stage: "Potential partner",
      next_follow_up_date: "",
      assigned_responsibility: "",
      notes: "",
    });
    loadPartners();
  };

  const handleStageChange = async (partner: PartnerRecord, stage: PipelineStage) => {
    const res = await fetch(`/api/partners/${partner.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pipeline_stage: stage,
        last_interaction_date: new Date().toISOString().slice(0, 10),
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast({ title: "Update failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: `${partner.organisation_name} moved to ${stage}`, variant: "success" });
    loadPartners();
  };

  const handleDelete = async (partner: PartnerRecord) => {
    const ok = await confirm({
      title: "Delete Partnership Record",
      description: `Delete "${partner.organisation_name}" from your CRM?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;

    const res = await fetch(`/api/partners/${partner.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: "Delete failed", variant: "error" });
      return;
    }
    toast({ title: "Partner removed", variant: "success" });
    if (selectedPartner?.id === partner.id) {
      setSelectedPartner(null);
      setAssistDraft(null);
    }
    loadPartners();
  };

  const handleRunAssistant = async () => {
    if (!selectedPartner) return;
    setAssisting(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/partnership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: selectedPartner.id,
          assistType,
          additionalContext: assistContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.message || data.error || "AI partnership assistant unavailable.");
        return;
      }
      setAssistDraft(data.draft);
      toast({ title: "Partnership draft generated", variant: "success" });
    } finally {
      setAssisting(false);
    }
  };

  const handleSaveToComms = async () => {
    if (!assistDraft || !selectedPartner) return;
    const res = await fetch("/api/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        communication_type: "Partnership outreach",
        tone: "Professional & Warm",
        purpose: `${assistType.replace(/_/g, " ")} for ${selectedPartner.organisation_name}`,
        related_partner_id:
          selectedPartner.data_classification !== "Public Verified"
            ? selectedPartner.id
            : null,
        related_label: selectedPartner.organisation_name,
        to_addresses: [],
        cc_addresses: assistDraft.recommended_cc,
        subject: assistDraft.subject || assistDraft.title,
        body: assistDraft.content,
        document_status: "Draft",
        data_classification: "AI Generated",
      }),
    });

    if (!res.ok) {
      toast({ title: "Could not save draft", variant: "error" });
      return;
    }
    toast({
      title: "Saved to Communications",
      description: "Editable draft stored without sending.",
      variant: "success",
    });
  };

  return (
    <div className="space-y-6">
      {/* Three Summary KPI Cards */}
      <section aria-label="Partnership summary" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium text-muted-foreground">
              Public collaborators & partners
            </h2>
            <Handshake className="h-[18px] w-[18px] text-[#795548] dark:text-[#DCC4AA]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="tabular-nums text-[30px] font-semibold leading-[36px] text-foreground">
              {allPublic.length}
            </span>
            <span className="text-[12px] text-muted-foreground">Public Verified</span>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium text-muted-foreground">
              Active pipeline prospects
            </h2>
            <MailOpen className="h-[18px] w-[18px] text-[#795548] dark:text-[#DCC4AA]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="tabular-nums text-[30px] font-semibold leading-[36px] text-foreground">
              {allSimulated.length}
            </span>
            <span className="text-[12px] text-muted-foreground">Simulated CRM</span>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium text-muted-foreground">
              Confirmed in pipeline
            </h2>
            <CalendarDaysBadgeCount
              count={allSimulated.filter((p) => p.pipeline_stage === "Confirmed").length}
            />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="tabular-nums text-[30px] font-semibold leading-[36px] text-foreground">
              {allSimulated.filter((p) => p.pipeline_stage === "Confirmed").length}
            </span>
            <span className="text-[12px] text-muted-foreground">8 pipeline stages</span>
          </div>
        </Card>
      </section>

      {/* Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organisations, notes, or collaboration interest..."
                className="pl-9"
              />
            </div>
            <div className="w-52">
              <Select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                aria-label="Filter by pipeline stage"
              >
                <option value="ALL">All Stages & Public</option>
                <option value="PUBLIC">Public Verified Only</option>
                {PIPELINE_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Button type="button" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" />
            Add partner
          </Button>
        </div>
      </Card>

      {showCreate && (
        <Card className="p-6">
          <h2 className="text-[16px] font-semibold">Add Workspace Partnership Record</h2>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Organisation Name *</label>
              <Input
                required
                value={form.organisation_name}
                onChange={(e) =>
                  setForm({ ...form, organisation_name: e.target.value })
                }
                placeholder="e.g., Acme Cloud Labs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <Input
                value={form.organisation_category}
                onChange={(e) =>
                  setForm({ ...form, organisation_category: e.target.value })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Collaboration Interest</label>
              <Select
                value={form.collaboration_interest}
                onChange={(e) =>
                  setForm({ ...form, collaboration_interest: e.target.value })
                }
              >
                <option value="Events and hackathons">Events and hackathons</option>
                <option value="Workshops and speakers">Workshops and speakers</option>
                <option value="Sponsorships and resources">Sponsorships and resources</option>
                <option value="Careers and internships">Careers and internships</option>
                <option value="Community collaborations">Community collaborations</option>
                <option value="Projects and startups">Projects and startups</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Pipeline Stage</label>
              <Select
                value={form.pipeline_stage}
                onChange={(e) =>
                  setForm({ ...form, pipeline_stage: e.target.value as PipelineStage })
                }
              >
                {PIPELINE_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Assigned Owner</label>
              <Input
                value={form.assigned_responsibility}
                onChange={(e) =>
                  setForm({ ...form, assigned_responsibility: e.target.value })
                }
                placeholder="Optional"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Next Follow-Up Date</label>
              <Input
                type="date"
                value={form.next_follow_up_date}
                onChange={(e) =>
                  setForm({ ...form, next_follow_up_date: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Notes</label>
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Partner</Button>
            </div>
          </form>
        </Card>
      )}

      {/* AI Partnership Assistant Panel */}
      {selectedPartner && (
        <Card className="border-[#795548]/50">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 bg-[#F4E9DC]/60 dark:bg-[#36281F]/50">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#795548] dark:text-[#DCC4AA]" />
              <div>
                <h2 className="text-[15px] font-semibold">
                  AI Partnership Assistant — {selectedPartner.organisation_name}
                </h2>
                <p className="text-[12px] text-muted-foreground">
                  Generates outreach drafts, meeting agendas, proposals, and follow-ups
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedPartner(null);
                setAssistDraft(null);
              }}
            >
              Close
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Draft Type</label>
                <Select
                  value={assistType}
                  onChange={(e) =>
                    setAssistType(e.target.value as typeof assistType)
                  }
                >
                  <option value="outreach_draft">Outreach Draft</option>
                  <option value="meeting_agenda">Meeting Agenda</option>
                  <option value="collaboration_proposal">Collaboration Proposal</option>
                  <option value="follow_up_draft">Follow-Up Draft</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">
                  Context / Specific Objective
                </label>
                <div className="flex gap-2">
                  <Input
                    value={assistContext}
                    onChange={(e) => setAssistContext(e.target.value)}
                    placeholder="e.g., Propose a hands-on workshop slot for next month"
                  />
                  <Button type="button" onClick={handleRunAssistant} disabled={assisting}>
                    <Sparkles className="h-4 w-4" />
                    {assisting ? "Drafting..." : "Generate"}
                  </Button>
                </div>
              </div>
            </div>

            {aiError && <AIUnavailableBanner message={aiError} />}

            {assistDraft && (
              <div className="space-y-3 rounded-[10px] border border-border bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold">{assistDraft.title}</p>
                    {assistDraft.subject && (
                      <p className="text-xs text-muted-foreground">
                        Subject: {assistDraft.subject}
                      </p>
                    )}
                    {assistDraft.recommended_cc.length > 0 && (
                      <p className="text-[11px] font-medium text-[#795548] dark:text-[#DCC4AA]">
                        Recommended CC: {assistDraft.recommended_cc.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(assistDraft.content);
                        toast({ title: "Copied to clipboard", variant: "success" });
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                    <Button type="button" size="sm" onClick={handleSaveToComms}>
                      <Save className="h-3.5 w-3.5" />
                      Save to Communications
                    </Button>
                  </div>
                </div>
                <Textarea
                  rows={8}
                  value={assistDraft.content}
                  onChange={(e) =>
                    setAssistDraft({ ...assistDraft, content: e.target.value })
                  }
                />
                {assistDraft.suggested_next_steps.length > 0 && (
                  <div className="text-xs">
                    <p className="font-semibold">Suggested Next Steps:</p>
                    <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                      {assistDraft.suggested_next_steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <>
          {/* Simulated & Workspace Pipeline */}
          {stageFilter !== "PUBLIC" && (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[18px] font-semibold text-foreground">
                    Partner pipeline ({workspacePartners.length})
                  </h2>
                  <p className="text-[13px] text-muted-foreground">
                    Simulated demonstration CRM records showcasing all 8 pipeline stages
                  </p>
                </div>
                <ClassificationBadge classification="Simulated" />
              </CardHeader>
              <div className="overflow-x-auto">
                {workspacePartners.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={<Handshake className="h-5 w-5" />}
                      title="No workspace partnership prospects match"
                      description="Add a prospect or clear your active filter."
                    />
                  </div>
                ) : (
                  <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-border bg-background/60 text-[12px] font-medium text-muted-foreground">
                        <th className="py-3 pl-5 pr-3">Organization</th>
                        <th className="px-3 py-3">Interest</th>
                        <th className="px-3 py-3">Pipeline stage</th>
                        <th className="px-3 py-3">Next follow-up</th>
                        <th className="px-3 py-3">Owner</th>
                        <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {workspacePartners.map((p) => (
                        <tr key={p.id} className="transition-colors hover:bg-background/40">
                          <td className="py-3.5 pl-5 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {p.organisation_name}
                              </span>
                              <ClassificationBadge classification={p.data_classification} />
                            </div>
                            <p className="mt-0.5 text-[12px] text-muted-foreground">
                              {p.organisation_category || "Unspecified"} ·{" "}
                              {displayOrUnavailable(p.website_url)}
                            </p>
                          </td>
                          <td className="px-3 py-3.5">
                            {p.collaboration_interest || "Unspecified"}
                          </td>
                          <td className="px-3 py-3.5">
                            <Select
                              value={p.pipeline_stage || "Potential partner"}
                              onChange={(e) =>
                                handleStageChange(p, e.target.value as PipelineStage)
                              }
                              className="w-40 py-1 text-xs"
                            >
                              {PIPELINE_STAGES.map((stage) => (
                                <option key={stage} value={stage}>
                                  {stage}
                                </option>
                              ))}
                            </Select>
                          </td>
                          <td className="px-3 py-3.5 tabular-nums">
                            {p.next_follow_up_date || "Not scheduled"}
                          </td>
                          <td className="px-3 py-3.5">
                            {p.assigned_responsibility || "Unassigned"}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setSelectedPartner(p);
                                  setAssistDraft(null);
                                  setAiError(null);
                                }}
                              >
                                <Sparkles className="h-3 w-3 text-[#795548] dark:text-[#DCC4AA]" />
                                Draft follow-up
                              </Button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p)}
                                className="rounded p-1.5 text-muted-foreground hover:bg-[#F6E5DE] hover:text-[#93000A]"
                                aria-label={`Delete ${p.organisation_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>
          )}

          {/* Publicly Listed Collaborators & Documented Partners */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-semibold text-foreground">
                  Verified DevCatalyst collaborators & partners ({publicPartners.length})
                </h2>
                <p className="text-[13px] text-muted-foreground">
                  Read-only public records. Homepage collaborators retain status
                  &ldquo;Publicly listed collaborator&rdquo; with no invented pipeline stages.
                </p>
              </div>
              <ClassificationBadge classification="Public Verified" />
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border bg-background/60 text-[12px] font-medium text-muted-foreground">
                    <th className="py-3 pl-5 pr-3">Organization</th>
                    <th className="px-3 py-3">Relationship status</th>
                    <th className="px-3 py-3">Collaboration scope</th>
                    <th className="px-3 py-3">Public website</th>
                    <th className="py-3 pl-3 pr-5 text-right">Source & assist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {publicPartners.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-background/40">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {p.organisation_name}
                          </span>
                          <Lock className="h-3 w-3 text-muted-foreground" />
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">
                          {p.notes}
                        </p>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge className={getStatusBadgeClass(p.relationship_type)}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                          {p.relationship_type}
                        </Badge>
                      </td>
                      <td className="px-3 py-3.5">
                        {displayOrUnavailable(p.collaboration_interest)}
                      </td>
                      <td className="px-3 py-3.5 text-muted-foreground">
                        {displayOrUnavailable(p.website_url)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {p.source_url && (
                            <a
                              href={p.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-[8px] border border-border px-2.5 py-1 text-[11px] hover:bg-muted"
                            >
                              Source <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedPartner(p);
                              setAssistDraft(null);
                              setAiError(null);
                            }}
                          >
                            <Sparkles className="h-3 w-3 text-[#795548] dark:text-[#DCC4AA]" />
                            Draft notes
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function CalendarDaysBadgeCount({ count }: { count: number }) {
  return (
    <span className="inline-flex h-[18px] items-center justify-center rounded-full bg-[#E8EFE2] px-2 text-[11px] font-semibold text-[#283322]">
      {count}
    </span>
  );
}
