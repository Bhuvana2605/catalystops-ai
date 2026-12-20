"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  BookOpen,
  Check,
  ExternalLink,
  Lock,
  Plus,
  RefreshCw,
  Search,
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
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
  type KnowledgeRecord,
  type KnowledgeSourceRecord,
} from "@/lib/types";
import { formatShortDate } from "@/lib/utils";

interface DiffItem {
  id: string;
  entityType: string;
  title: string;
  changeType: "new" | "modified" | "unchanged";
  sourceUrl: string | null;
  summary: string;
}

export function KnowledgeBaseClient({ initialQuery = "" }: { initialQuery?: string }) {
  const { toast, confirm } = useApp();
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [sources, setSources] = useState<KnowledgeSourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("ALL");

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    category: "Organisation information" as KnowledgeCategory,
    title: "",
    content: "",
    source_url: "",
  });

  const [refreshing, setRefreshing] = useState(false);
  const [refreshPreview, setRefreshPreview] = useState<{
    checkedAt: string;
    items: DiffItem[];
  } | null>(null);

  const loadKb = useCallback(async (searchText = query, cat = category) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchText.trim()) params.set("q", searchText.trim());
      if (cat !== "ALL") params.set("category", cat);
      const res = await fetch(`/api/knowledge?${params.toString()}`);
      const data = await res.json();
      setRecords(data.records || []);
      setSources(data.sources || []);
    } finally {
      setLoading(false);
    }
  }, [query, category]);

  useEffect(() => {
    loadKb(initialQuery, "ALL");
  }, [initialQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadKb(query, category);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        source_url: form.source_url || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: data.error, variant: "error" });
      return;
    }
    toast({ title: "Knowledge record added", variant: "success" });
    setShowCreate(false);
    setForm({
      category: "Organisation information",
      title: "",
      content: "",
      source_url: "",
    });
    loadKb(query, category);
  };

  const handleArchive = async (rec: KnowledgeRecord) => {
    const ok = await confirm({
      title: "Archive Knowledge Record",
      description: `Archive "${rec.title}" from your active knowledge base?`,
      confirmLabel: "Archive",
    });
    if (!ok) return;

    const res = await fetch("/api/knowledge", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rec.id, is_archived: true }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast({ title: "Archive failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Record archived", variant: "success" });
    loadKb(query, category);
  };

  const handlePreviewRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/knowledge/refresh");
      const data = await res.json();
      setRefreshPreview(data);
    } finally {
      setRefreshing(false);
    }
  };

  const handleConfirmRefresh = async () => {
    const res = await fetch("/api/knowledge/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    if (!res.ok) {
      toast({ title: "Refresh confirmation failed", variant: "error" });
      return;
    }
    toast({
      title: "Public source snapshot verified",
      description: "Activity log updated. No existing records were overwritten.",
      variant: "success",
    });
    setRefreshPreview(null);
  };

  return (
    <div className="space-y-6">
      {/* Search & Controls */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Full-text search knowledge base..."
                className="pl-9"
              />
            </div>
            <div className="w-56">
              <Select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  loadKb(query, e.target.value);
                }}
              >
                <option value="ALL">All Categories</option>
                {KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handlePreviewRefresh}
              disabled={refreshing}
            >
              <RefreshCw className={`h-4 w-4 text-[#795548] dark:text-[#DCC4AA] ${refreshing ? "animate-spin" : ""}`} />
              Check refresh
            </Button>
            <Button type="button" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="h-4 w-4" />
              New article
            </Button>
          </div>
        </div>
      </Card>

      {/* Source Refresh Diff Preview */}
      {refreshPreview && (
        <Card className="border-[#795548]/40">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 bg-[#F4E9DC]/60 dark:bg-[#36281F]/50">
            <div>
              <h2 className="text-[15px] font-semibold">
                Manual Source Refresh — Proposed Changes Preview
              </h2>
              <p className="text-xs text-muted-foreground">
                Existing records are never silently overwritten. Checked{" "}
                {refreshPreview.items.length} public records.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRefreshPreview(null)}
              >
                Close
              </Button>
              <Button type="button" size="sm" onClick={handleConfirmRefresh}>
                <Check className="h-3.5 w-3.5" />
                Log verification check
              </Button>
            </div>
          </CardHeader>
          <CardContent className="max-h-72 space-y-2 overflow-y-auto p-4 text-xs">
            {refreshPreview.items.map((item) => (
              <div
                key={`${item.entityType}-${item.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border px-3 py-2"
              >
                <div>
                  <span className="font-semibold">{item.title}</span>{" "}
                  <span className="text-muted-foreground">({item.entityType})</span>
                  <p className="text-[11px] text-muted-foreground">{item.summary}</p>
                </div>
                <Badge
                  className={
                    item.changeType === "unchanged"
                      ? "bg-[#E8EFE2] text-[#283322]"
                      : "bg-[#F4E9DC] text-[#46291E]"
                  }
                >
                  {item.changeType}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Add User Knowledge Record */}
      {showCreate && (
        <Card className="p-6">
          <h2 className="text-[16px] font-semibold">Add User-Provided Knowledge Record</h2>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Category *</label>
              <Select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as KnowledgeCategory })
                }
              >
                {KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Source URL (Optional)</label>
              <Input
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Title *</label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Internal Volunteer Briefing Guidelines"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Content *</label>
              <Textarea
                required
                rows={4}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Record</Button>
            </div>
          </form>
        </Card>
      )}

      {/* 8/4 Two-Column Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Playbooks & Knowledge Articles */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <h2 className="text-[18px] font-semibold">
              Indexed records ({records.length})
            </h2>
            <p className="text-[13px] text-muted-foreground">
              Verified DevCatalyst records and user playbooks used to ground the AI Assistant
            </p>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-72 w-full" />
            ) : records.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No matching knowledge records"
                description="Try another search keyword or category filter."
              />
            ) : (
              <div className="divide-y divide-border">
                {records.map((rec) => {
                  const isPublic = rec.data_classification === "Public Verified";
                  return (
                    <article key={rec.id} className="space-y-2 py-4 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <ClassificationBadge classification={rec.data_classification} />
                          <Badge className="bg-background text-foreground">{rec.category}</Badge>
                        </div>
                        {isPublic ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Lock className="h-3 w-3" /> Read-only
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleArchive(rec)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Archive className="h-3 w-3" />
                            Archive
                          </button>
                        )}
                      </div>

                      <h3 className="text-[14px] font-semibold text-foreground">{rec.title}</h3>
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted-foreground">
                        {rec.content}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                        <span>Extracted: {formatShortDate(rec.extracted_at)}</span>
                        {rec.source_url ? (
                          <a
                            href={rec.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#795548] hover:underline dark:text-[#DCC4AA]"
                          >
                            Official source <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span>Workspace entry</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right 4 Cols: Public Reference Sources Directory */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Public reference sources</h2>
            <span className="text-[11px] font-medium text-muted-foreground">Directory</span>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[13px] text-muted-foreground">
              Official DevCatalyst pages verified for the Knowledge Base.
            </p>
            <ul className="divide-y divide-border">
              {sources.map((src) => (
                <li key={src.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-foreground hover:text-[#795548] hover:underline"
                    >
                      {src.name}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {formatShortDate(src.extracted_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-muted-foreground">{src.summary}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
