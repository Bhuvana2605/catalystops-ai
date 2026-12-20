"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  Mail,
  Save,
  ShieldAlert,
  Sparkles,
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
import {
  COMMUNICATION_TYPES,
  type CommunicationRecord,
  type CommunicationType,
  type EventRecord,
  type PartnerRecord,
} from "@/lib/types";
import { formatDateTime, getStatusBadgeClass } from "@/lib/utils";

export function CommunicationsClient() {
  const { toast } = useApp();
  const [drafts, setDrafts] = useState<CommunicationRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "Draft" | "Reviewed" | "Archived">("ALL");

  const [commType, setCommType] = useState<CommunicationType>("Partnership outreach");
  const [tone, setTone] = useState("Professional & Warm");
  const [purpose, setPurpose] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [relatedEventId, setRelatedEventId] = useState("");
  const [relatedPartnerId, setRelatedPartnerId] = useState("");
  const [includeCcPolicy, setIncludeCcPolicy] = useState(true);

  const [toField, setToField] = useState("");
  const [ccField, setCcField] = useState("devcatalyst.2025@gmail.com");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [docStatus, setDocStatus] = useState<"Draft" | "Reviewed" | "Archived">("Draft");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, eRes, pRes] = await Promise.all([
        fetch("/api/communications"),
        fetch("/api/events"),
        fetch("/api/partners"),
      ]);
      const [cData, eData, pData] = await Promise.all([
        cRes.json(),
        eRes.json(),
        pRes.json(),
      ]);
      setDrafts(cData.communications || []);
      setEvents(eData.events || []);
      setPartners(pData.partners || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredDrafts = useMemo(
    () =>
      drafts.filter((d) => statusFilter === "ALL" || d.document_status === statusFilter),
    [drafts, statusFilter]
  );

  const handleGenerate = async () => {
    if (purpose.trim().length < 5) {
      toast({
        title: "Describe the communication purpose",
        description: "Enter at least 5 characters so the AI can draft accurately.",
        variant: "info",
      });
      return;
    }

    setGenerating(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/communicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          communicationType: commType,
          tone,
          purpose,
          recipientName,
          recipientEmail,
          relatedEventId: relatedEventId || null,
          relatedPartnerId: relatedPartnerId || null,
          includeDevCatalystCcPolicy: includeCcPolicy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.message || data.error || "Unable to generate communication draft.");
        return;
      }

      setEditingId(null);
      setSubject(data.draft.subject);
      setBody(data.draft.body);
      setToField((data.draft.suggested_to || []).join(", "));
      setCcField((data.draft.suggested_cc || []).join(", "));
      toast({
        title: "Communication draft ready",
        description: data.draft.policy_note,
        variant: "success",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!subject.trim() || !body.trim()) {
      toast({ title: "Subject and body are required", variant: "info" });
      return;
    }

    setSaving(true);
    try {
      const selectedEv = events.find((e) => e.id === relatedEventId);
      const selectedPtr = partners.find((p) => p.id === relatedPartnerId);

      const res = await fetch("/api/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          communication_type: commType,
          tone,
          purpose: purpose || null,
          related_event_id:
            selectedEv && selectedEv.data_classification !== "Public Verified"
              ? selectedEv.id
              : null,
          related_partner_id:
            selectedPtr && selectedPtr.data_classification !== "Public Verified"
              ? selectedPtr.id
              : null,
          related_label: selectedPtr?.organisation_name || selectedEv?.title || null,
          to_addresses: toField
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          cc_addresses: ccField
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          subject,
          body,
          document_status: docStatus,
          data_classification: "AI Generated",
        }),
      });
      if (!res.ok) {
        toast({ title: "Failed to save draft", variant: "error" });
        return;
      }
      toast({ title: "Draft saved to workspace", variant: "success" });
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    const content = `To: ${toField || "(Unspecified)"}\nCC: ${ccField || "(None)"}\nSubject: ${subject}\n\n${body}`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(subject || "communication-draft").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadDraftIntoEditor = (d: CommunicationRecord) => {
    setEditingId(d.id);
    setCommType((d.communication_type as CommunicationType) || "Partnership outreach");
    setTone(d.tone);
    setPurpose(d.purpose || "");
    setToField(d.to_addresses.join(", "));
    setCcField(d.cc_addresses.join(", "));
    setSubject(d.subject);
    setBody(d.body);
    setDocStatus(d.document_status);
  };

  return (
    <div className="space-y-6">
      {/* Policy Notice */}
      <div className="flex items-start gap-3 rounded-[12px] border border-[#DCC4AA] bg-[#F4E9DC]/70 p-4 text-[13px] dark:border-[#543E30] dark:bg-[#36281F]/50">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#46291E] dark:text-[#DCC4AA]" />
        <div>
          <p className="font-semibold text-foreground">
            Draft-Only Safety & DevCatalyst Email Policy
          </p>
          <p className="mt-0.5 text-muted-foreground">
            CatalystOps AI prepares editable drafts and previews only — it never sends
            emails automatically. For DevCatalyst general (
            <span className="font-semibold">contact@devcatalyst.in</span>) and partnership (
            <span className="font-semibold">partnerships@devcatalyst.in</span>) outreach,
            public policy requires CC&apos;ing{" "}
            <span className="font-semibold">devcatalyst.2025@gmail.com</span>.
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-[8px] border border-border bg-card p-1">
        {(["ALL", "Draft", "Reviewed", "Archived"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
              statusFilter === tab
                ? "bg-[#382820] text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab === "ALL" ? `All (${drafts.length})` : tab}
          </button>
        ))}
      </div>

      {/* Split Queue (5 cols) + Draft Composer/Editor (7 cols) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Saved Queue + AI Generator Form (5 cols) */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <Card className="overflow-hidden">
            <CardHeader>
              <h2 className="text-[15px] font-semibold">Saved drafts ({filteredDrafts.length})</h2>
            </CardHeader>
            {loading ? (
              <div className="p-4">
                <Skeleton className="h-32 w-full" />
              </div>
            ) : filteredDrafts.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Mail className="h-5 w-5" />}
                  title="No saved drafts"
                  description="Generate and save a communication draft to view it here."
                />
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredDrafts.map((d) => {
                  const selected = editingId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => loadDraftIntoEditor(d)}
                      className={`flex w-full flex-col gap-1.5 p-4 text-left transition-colors ${
                        selected
                          ? "border-l-2 border-[#382820] bg-background/70 dark:border-[#DCC4AA]"
                          : "hover:bg-background/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-foreground">
                          {d.related_label || d.communication_type}
                        </span>
                        <Badge className={getStatusBadgeClass(d.document_status)}>
                          {d.document_status}
                        </Badge>
                      </div>
                      <span className="line-clamp-1 text-[13px] text-foreground/90">
                        {d.subject}
                      </span>
                      <span className="tabular-nums text-[11px] text-muted-foreground">
                        {d.communication_type} · {formatDateTime(d.created_at)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-[15px] font-semibold">AI Draft Generator</h2>
              <p className="text-xs text-muted-foreground">
                Configure tone, context, and CC policy
              </p>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium">Communication Type</label>
                <Select
                  value={commType}
                  onChange={(e) => setCommType(e.target.value as CommunicationType)}
                >
                  {COMMUNICATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Tone</label>
                <Select value={tone} onChange={(e) => setTone(e.target.value)}>
                  <option value="Professional & Warm">Professional & Warm</option>
                  <option value="Executive & Concise">Executive & Concise</option>
                  <option value="Collaborative & Community-Focused">
                    Collaborative & Community-Focused
                  </option>
                  <option value="Polite Follow-Up">Polite Follow-Up</option>
                </Select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Recipient Name</label>
                  <Input
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Recipient Email</label>
                  <Input
                    value={recipientEmail}
                    onChange={(e) => {
                      setRecipientEmail(e.target.value);
                      setToField(e.target.value);
                    }}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Related Event</label>
                  <Select
                    value={relatedEventId}
                    onChange={(e) => setRelatedEventId(e.target.value)}
                  >
                    <option value="">None</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Related Partner</label>
                  <Select
                    value={relatedPartnerId}
                    onChange={(e) => setRelatedPartnerId(e.target.value)}
                  >
                    <option value="">None</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.organisation_name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Purpose & Key Points *</label>
                <Textarea
                  rows={3}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Describe what needs to be communicated..."
                />
              </div>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includeCcPolicy}
                  onChange={(e) => {
                    setIncludeCcPolicy(e.target.checked);
                    if (e.target.checked && !ccField.includes("devcatalyst.2025@gmail.com")) {
                      setCcField((prev) =>
                        prev ? `${prev}, devcatalyst.2025@gmail.com` : "devcatalyst.2025@gmail.com"
                      );
                    }
                  }}
                  className="accent-[#382820]"
                />
                Apply DevCatalyst CC policy (devcatalyst.2025@gmail.com)
              </label>

              <Button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="w-full"
              >
                <Sparkles className="h-4 w-4" />
                {generating ? "Generating Draft..." : "Generate AI draft"}
              </Button>

              {aiError && <AIUnavailableBanner message={aiError} />}
            </CardContent>
          </Card>
        </div>

        {/* Right: Draft Reader & Editor (7 cols) */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-semibold">Email preview & editor</h2>
                <ClassificationBadge classification="AI Generated" />
              </div>
              <p className="text-[12px] text-muted-foreground">
                Edit To, CC, Subject, and Body before copying or saving
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `To: ${toField}\nCC: ${ccField}\nSubject: ${subject}\n\n${body}`
                  );
                  toast({ title: "Copied email draft", variant: "success" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleDownload}>
                <Download className="h-3.5 w-3.5" />
                Download
              </Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save draft"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">To (Preview)</label>
                <Input
                  value={toField}
                  onChange={(e) => setToField(e.target.value)}
                  placeholder="recipient@example.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">CC (Preview)</label>
                <Input
                  value={ccField}
                  onChange={(e) => setCcField(e.target.value)}
                  placeholder="devcatalyst.2025@gmail.com"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium">Subject Line</label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Enter or generate a subject line..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Status</label>
                <Select
                  value={docStatus}
                  onChange={(e) =>
                    setDocStatus(e.target.value as "Draft" | "Reviewed" | "Archived")
                  }
                >
                  <option value="Draft">Draft</option>
                  <option value="Reviewed">Reviewed</option>
                  <option value="Archived">Archived</option>
                </Select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Message Body</label>
              <Textarea
                rows={15}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Generated draft will appear here for editing..."
                className="leading-relaxed"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
