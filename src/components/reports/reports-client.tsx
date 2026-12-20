"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileText,
  Printer,
  Save,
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
  REPORT_TYPES,
  type MeetingNoteRecord,
  type ReportRecord,
  type ReportType,
} from "@/lib/types";
import { formatDateTime, getStatusBadgeClass } from "@/lib/utils";

export function ReportsClient() {
  const { toast } = useApp();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [notes, setNotes] = useState<MeetingNoteRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [reportType, setReportType] = useState<ReportType>("Weekly operations report");
  const [title, setTitle] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [participants, setParticipants] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [verifiedFacts, setVerifiedFacts] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [docStatus, setDocStatus] = useState<"Draft" | "Finalized" | "Archived">("Draft");

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reports");
      const data = await res.json();
      setReports(data.reports || []);
      setNotes(data.meetingNotes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    setGenerating(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType,
          title: title.trim() || undefined,
          rawNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.message || data.error || "Unable to generate document.");
        return;
      }

      setEditingId(null);
      setTitle(data.report.title);
      setMarkdown(data.report.content_markdown);
      setVerifiedFacts(data.report.verified_facts || []);
      setRecommendations(data.report.proposed_recommendations || []);
      toast({
        title: `${reportType} generated`,
        description: "Review verified facts vs recommendations before saving.",
        variant: "success",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim() || !markdown.trim()) {
      toast({ title: "Title and content are required", variant: "info" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          title,
          report_type: reportType,
          content_markdown: markdown,
          verified_facts: verifiedFacts,
          proposed_recommendations: recommendations,
          document_status: docStatus,
          data_classification: "AI Generated",
          raw_notes: rawNotes || undefined,
          participants: participants || undefined,
        }),
      });
      if (!res.ok) {
        toast({ title: "Save failed", variant: "error" });
        return;
      }
      toast({ title: "Document saved", variant: "success" });
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleExportMarkdown = () => {
    const content = `# ${title || reportType}\n\n${markdown}`;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || reportType).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadReport = (r: ReportRecord) => {
    setEditingId(r.id);
    setTitle(r.title);
    setReportType((r.report_type as ReportType) || "Weekly operations report");
    setMarkdown(r.content_markdown);
    setVerifiedFacts(r.verified_facts || []);
    setRecommendations(r.proposed_recommendations || []);
    setDocStatus(r.document_status);
  };

  return (
    <div className="space-y-6">
      {/* Main 12-Col Layout: 8 Cols Editor / 4 Cols Generator & Recent Briefs */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Generator Controls & Brief Archive (5 cols) */}
        <div className="no-print flex flex-col gap-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <h2 className="text-[15px] font-semibold">Generate report, MOM, or SOP</h2>
              <p className="text-xs text-muted-foreground">
                Combines pasted meeting notes with live workspace & DevCatalyst database records
              </p>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium">Document Format</label>
                <Select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as ReportType)}
                >
                  {REPORT_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Document Title (Optional)</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Auto-generated if left blank"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Participants (Optional)</label>
                <Input
                  value={participants}
                  onChange={(e) => setParticipants(e.target.value)}
                  placeholder="e.g., Bhuvana, Logistics Lead, Partner Rep"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium">Meeting Notes / Input Context</label>
                  {notes[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawNotes(notes[0].raw_notes);
                        setParticipants(notes[0].participants || "");
                      }}
                      className="text-[11px] font-semibold text-[#795548] hover:underline dark:text-[#DCC4AA]"
                    >
                      Load sample note
                    </button>
                  )}
                </div>
                <Textarea
                  rows={6}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="Paste raw meeting notes or leave blank to compile directly from workspace records..."
                />
              </div>

              <Button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="w-full"
              >
                <Sparkles className="h-4 w-4" />
                {generating ? "Generating Document..." : `Generate ${reportType}`}
              </Button>

              {aiError && <AIUnavailableBanner message={aiError} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Recent briefs ({reports.length})</h2>
              <span className="text-[11px] text-muted-foreground">Archive</span>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-32 w-full" />
              ) : reports.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title="No saved reports yet"
                  description="Generate a meeting summary, weekly operations report, or SOP."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {reports.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-foreground">
                          {r.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span>{r.report_type}</span>
                          <span>·</span>
                          <span className="tabular-nums">{formatDateTime(r.created_at)}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge className={getStatusBadgeClass(r.document_status)}>
                          {r.document_status}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => handleLoadReport(r)}
                          className="text-[12px] font-semibold text-[#795548] hover:text-foreground dark:text-[#DCC4AA]"
                        >
                          Open
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Report Editor & Print-Ready Preview (7 cols) */}
        <Card className="print-only-content lg:col-span-7">
          <CardHeader className="no-print flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-semibold">Editable document & export</h2>
                <ClassificationBadge classification="AI Generated" />
              </div>
              <p className="text-xs text-muted-foreground">
                Verified facts are separated from AI-proposed recommendations
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleExportMarkdown}>
                <Download className="h-3.5 w-3.5" />
                Export .md
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="no-print grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium">Title</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Status</label>
                <Select
                  value={docStatus}
                  onChange={(e) =>
                    setDocStatus(e.target.value as "Draft" | "Finalized" | "Archived")
                  }
                >
                  <option value="Draft">Draft</option>
                  <option value="Finalized">Finalized</option>
                  <option value="Archived">Archived</option>
                </Select>
              </div>
            </div>

            {(verifiedFacts.length > 0 || recommendations.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[10px] border border-[#B8C5AD]/70 bg-[#E8EFE2]/60 p-3.5 text-xs dark:border-[#3D4E37] dark:bg-[#243020]/60">
                  <p className="font-semibold text-[#283322] dark:text-[#C5D4BA]">
                    Verified / Observed Facts
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                    {verifiedFacts.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[10px] border border-[#DCC4AA]/80 bg-[#F4E9DC]/60 p-3.5 text-xs dark:border-[#543E30] dark:bg-[#36281F]/60">
                  <p className="font-semibold text-[#46291E] dark:text-[#E8D2BA]">
                    Proposed Recommendations
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                    {recommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="no-print">
              <label className="mb-1 block text-xs font-medium">Markdown Content</label>
              <Textarea
                rows={18}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                className="font-mono text-xs leading-relaxed"
                placeholder="Generated Markdown report or SOP will appear here..."
              />
            </div>

            {/* Print-only formatted view */}
            <div className="hidden print:block">
              <h1 className="font-editorial text-2xl font-semibold">{title || reportType}</h1>
              <p className="mt-1 text-xs text-neutral-500">
                CatalystOps AI · {reportType} · Generated {new Date().toLocaleDateString()}
              </p>
              <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">
                {markdown}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
