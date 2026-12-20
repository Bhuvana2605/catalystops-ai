"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import type { KnowledgeSourceRecord, UserProfile } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";

interface SettingsPayload {
  profile: UserProfile;
  sources: KnowledgeSourceRecord[];
  config: {
    aiConfigured: boolean;
    geminiModel: string;
    googleCalendarConfigured: boolean;
    supabaseConfigured: boolean;
    workspaceMode: "supabase" | "demo";
    isDemoUser: boolean;
  };
}

export function SettingsClient() {
  const { theme, setTheme, toast, confirm } = useApp();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [organisation, setOrganisation] = useState("");

  const [senderEmail, setSenderEmail] = useState("partnerships@devcatalyst.in");
  const [ccEmail, setCcEmail] = useState("devcatalyst.2025@gmail.com");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [isAdmin, setIsAdmin] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, tRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/team"),
      ]);
      const json: SettingsPayload = await sRes.json();
      const teamJson = await tRes.json();
      setData(json);
      setFullName(json.profile.full_name || "");
      setRoleTitle(json.profile.role_title || "");
      setOrganisation(json.profile.organisation || "");
      if (teamJson?.workspace) {
        setSenderEmail(teamJson.workspace.default_sender_email || "partnerships@devcatalyst.in");
        setCcEmail(teamJson.workspace.default_cc_email || "devcatalyst.2025@gmail.com");
        setTimezone(teamJson.workspace.timezone || "Asia/Kolkata");
      }
      setIsAdmin(teamJson?.currentMember?.role === "Admin");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          role_title: roleTitle,
          organisation,
          theme_preference: theme,
        }),
      });
      if (!res.ok) {
        toast({ title: "Failed to save profile", variant: "error" });
        return;
      }
      toast({ title: "Profile updated", variant: "success" });
      loadSettings();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkspaceDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_workspace",
        default_sender_email: senderEmail,
        default_cc_email: ccEmail,
        timezone,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Save failed", description: json.error, variant: "error" });
      return;
    }
    toast({ title: "Workspace defaults saved", variant: "success" });
  };

  const handleResetDemo = async () => {
    const ok = await confirm({
      title: "Reset Demo Workspace",
      description:
        "Restore all simulated projects, tasks, outreach drafts, and calendar entries back to the initial demonstration snapshot? Public Verified records remain unchanged.",
      confirmLabel: "Reset Demo Data",
      destructive: true,
    });
    if (!ok) return;

    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_demo" }),
    });
    if (!res.ok) {
      toast({ title: "Reset failed", variant: "error" });
      return;
    }
    toast({
      title: "Demo workspace reset",
      description: "Initial demonstration scenarios have been restored.",
      variant: "success",
    });
  };

  const handleExport = async () => {
    const res = await fetch("/api/settings?export=1");
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `catalystops-workspace-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Workspace JSON exported", variant: "success" });
  };

  if (loading || !data) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6">
      <Card>
        <CardHeader>
          <h2 className="text-[18px] font-semibold">Workspace profile</h2>
          <p className="text-[13px] text-muted-foreground">
            Member identity, role title, and theme preference
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Display Name</label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Role Title</label>
              <Input required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Workspace / Organisation</label>
              <Input required value={organisation} onChange={(e) => setOrganisation(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Theme Preference</label>
              <Select
                value={theme}
                onChange={(e) => setTheme(e.target.value as "light" | "dark")}
              >
                <option value="light">Pastel Cream (Light)</option>
                <option value="dark">Espresso (Dark)</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-[18px] font-semibold">Outreach & Calendar Defaults</h2>
          <p className="text-[13px] text-muted-foreground">
            Configurable official sender address, mandatory CC default, and workspace timezone
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveWorkspaceDefaults} className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Default Sender Email</label>
              <Input
                disabled={!isAdmin}
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Default CC Email</label>
              <Input
                disabled={!isAdmin}
                value={ccEmail}
                onChange={(e) => setCcEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Timezone</label>
              <Input
                disabled={!isAdmin}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
            {isAdmin && (
              <div className="sm:col-span-3">
                <Button type="submit" size="sm">
                  <Save className="h-3.5 w-3.5" /> Save Workspace Defaults
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-[18px] font-semibold">Integrations & Data Status</h2>
          <p className="text-[13px] text-muted-foreground">
            Server credentials are never exposed to the browser
          </p>
        </CardHeader>
        <CardContent className="space-y-3 text-[13px]">
          <div className="flex items-center justify-between rounded-[8px] border border-border bg-background/60 p-3.5">
            <div className="flex items-center gap-3">
              <Sparkles className="h-4 w-4 text-[#795548] dark:text-[#DCC4AA]" />
              <div>
                <p className="font-semibold">Gemini AI Service</p>
                <p className="text-xs text-muted-foreground">
                  Active model: <code>{data.config.geminiModel}</code>
                </p>
              </div>
            </div>
            {data.config.aiConfigured ? (
              <Badge className="border-[#B8C5AD]/60 bg-[#E8EFE2] text-[#283322]">
                <CheckCircle2 className="h-3 w-3" /> Configured
              </Badge>
            ) : (
              <Badge className="border-[#DCC4AA] bg-[#F4E9DC] text-[#46291E]">
                <XCircle className="h-3 w-3" /> Key Not Set
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-border bg-background/60 p-3.5">
            <div className="flex items-center gap-3">
              <CalendarDays className="h-4 w-4 text-[#795548] dark:text-[#DCC4AA]" />
              <div>
                <p className="font-semibold">Google Calendar OAuth</p>
                <p className="text-xs text-muted-foreground">
                  ICS export is always active; Google API requires server OAuth credentials
                </p>
              </div>
            </div>
            {data.config.googleCalendarConfigured ? (
              <Badge className="border-[#B8C5AD]/60 bg-[#E8EFE2] text-[#283322]">
                <CheckCircle2 className="h-3 w-3" /> Configured
              </Badge>
            ) : (
              <Badge className="border-[#DCC4AA] bg-[#F4E9DC] text-[#46291E]">
                Not Configured
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-border bg-background/60 p-3.5">
            <div className="flex items-center gap-3">
              <Database className="h-4 w-4 text-[#795548] dark:text-[#DCC4AA]" />
              <div>
                <p className="font-semibold">Database & Authentication Mode</p>
                <p className="text-xs text-muted-foreground">
                  {data.config.supabaseConfigured
                    ? "Supabase PostgreSQL + Workspace RLS"
                    : "Isolated Portfolio Demo Store"}
                </p>
              </div>
            </div>
            <Badge className="bg-background text-foreground">{data.config.workspaceMode}</Badge>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export Workspace JSON
            </Button>
            {data.config.isDemoUser && (
              <Button type="button" variant="danger" onClick={handleResetDemo}>
                <RotateCcw className="h-4 w-4" />
                Reset Demo Data
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-[18px] font-semibold">Verified Public Source Registry</h2>
        </CardHeader>
        <CardContent className="divide-y divide-border text-[13px]">
          {data.sources.map((src) => (
            <div
              key={src.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="font-semibold">{src.name}</p>
                <p className="text-xs text-muted-foreground">{src.summary}</p>
                <p className="mt-0.5 tabular-nums text-[11px] text-muted-foreground">
                  Extracted: {formatShortDate(src.extracted_at)}
                </p>
              </div>
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-[8px] border border-border px-2.5 py-1.5 text-xs font-medium text-[#795548] hover:bg-muted dark:text-[#DCC4AA]"
              >
                {src.url}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-start gap-3 p-5 text-[13px]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#283322] dark:text-[#B8C5AD]" />
          <div className="space-y-1.5">
            <h2 className="font-semibold">Privacy & Portfolio Mode Disclaimer</h2>
            <p className="text-muted-foreground">
              CatalystOps AI is an independent portfolio prototype inspired by
              DevCatalyst&apos;s public event history and operational workflows. It does
              not claim official adoption by DevCatalyst, keeps demo users strictly
              isolated from real operational workspaces, and never exposes private
              outreach records, speaker details, or original reference documents to
              public demo sessions.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
