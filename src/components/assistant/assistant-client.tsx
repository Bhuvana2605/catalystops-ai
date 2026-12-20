"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  FileText,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  AIUnavailableBanner,
  Button,
  Card,
  CardContent,
  CardHeader,
  ClassificationBadge,
  Skeleton,
} from "@/components/ui/primitives";
import type { AIConversation, AIMessage } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const SUGGESTED_PROMPTS = [
  "What is DevCatalyst's official email and CC policy?",
  "Which collaborators and event partners are publicly documented on DevCatalyst?",
  "Summarise the 16 Event Gallery folders and distinguish community photo folders.",
  "Prioritise my pending and overdue simulated operational tasks for today.",
  "Draft an SOP for onboarding a new DevCatalyst workshop partner.",
  "What was DevCatalyst's annual sponsorship revenue in 2025?",
];

export function AssistantClient({ initialPrompt = "" }: { initialPrompt?: string }) {
  const { toast } = useApp();
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadChat = useCallback(async (convId?: string | null) => {
    setLoading(true);
    try {
      const url = convId
        ? `/api/ai/chat?conversationId=${encodeURIComponent(convId)}`
        : "/api/ai/chat";
      const res = await fetch(url);
      const data = await res.json();
      setConversations(data.conversations || []);
      setActiveId(data.activeConversationId || null);
      setMessages(data.messages || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  const handleSend = async (textOverride?: string) => {
    const content = (textOverride ?? prompt).trim();
    if (!content || sending) return;

    setSending(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeId,
          message: content,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.message || data.error || "AI assistant is currently unavailable.");
        return;
      }

      setPrompt("");
      await loadChat(data.conversationId);
    } finally {
      setSending(false);
    }
  };

  const handleSaveAsDocument = async (msg: AIMessage) => {
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `Assistant Output — ${new Date().toISOString().slice(0, 10)}`,
        report_type: "Decision summary",
        content_markdown: msg.content,
        document_status: "Draft",
        data_classification: "AI Generated",
      }),
    });
    if (!res.ok) {
      toast({ title: "Could not save document", variant: "error" });
      return;
    }
    toast({
      title: "Saved to Reports",
      description: "You can edit or export it from the Reports page.",
      variant: "success",
    });
  };

  const activeConv = conversations.find((c) => c.id === activeId);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Left Column: Active Workspace Thread (8 of 12 cols) */}
      <Card className="flex flex-col gap-5 p-5 sm:p-6 lg:col-span-8">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-[18px] w-[18px] text-[#795548] dark:text-[#DCC4AA]" />
            <h2 className="text-[15px] font-semibold text-foreground">
              {activeConv?.title || "New Operations Session"}
            </h2>
          </div>
          {activeConv && (
            <span className="tabular-nums text-[12px] font-medium text-muted-foreground">
              {formatDateTime(activeConv.updated_at)}
            </span>
          )}
        </div>

        {/* Conversation Thread */}
        <div className="flex min-h-[340px] max-h-[520px] flex-col gap-5 overflow-y-auto pr-1">
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : messages.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4E9DC] text-[#46291E] dark:bg-[#36281F] dark:text-[#E8D2BA]">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="mt-3 text-[15px] font-semibold text-foreground">
                Grounded AI Operations Assistant
              </p>
              <p className="mt-1 max-w-md text-[13px] text-muted-foreground">
                Ask about verified DevCatalyst records, draft SOPs, or prioritise
                workspace tasks. Responses cite source URLs or report when data is
                unavailable.
              </p>
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#382820] text-[11px] font-medium text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]">
                    You
                  </span>
                  <div className="max-w-2xl rounded-[12px] border border-border bg-background px-4 py-3">
                    <p className="text-[14px] leading-[21px] text-foreground">
                      {msg.content}
                    </p>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F4E9DC] text-[#46291E] dark:bg-[#36281F] dark:text-[#E8D2BA]">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-muted-foreground">
                        CatalystOps AI
                        {msg.model_name ? ` · ${msg.model_name}` : ""}
                      </span>
                      <ClassificationBadge classification={msg.data_classification} />
                    </div>

                    <div className="whitespace-pre-wrap text-[14px] leading-[22px] text-foreground">
                      {msg.content}
                    </div>

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Retrieved sources:
                        </span>
                        {msg.citations.map((c, idx) =>
                          c.source_url ? (
                            <a
                              key={`${c.record_id}-${idx}`}
                              href={c.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] text-foreground transition-colors hover:border-[#795548]"
                            >
                              {c.title}
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <span
                              key={`${c.record_id}-${idx}`}
                              className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px]"
                            >
                              {c.title}
                            </span>
                          )
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSaveAsDocument(msg)}
                      >
                        <FileText className="h-3.5 w-3.5 text-[#795548] dark:text-[#DCC4AA]" />
                        Save output as document
                      </Button>
                    </div>
                  </div>
                </div>
              )
            )
          )}
        </div>

        {aiError && <AIUnavailableBanner message={aiError} />}

        {/* Prompt Composer */}
        <footer className="flex flex-col gap-3 border-t border-border pt-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={sending}
              placeholder="Paste notes, ask about DevCatalyst, or request an SOP..."
              className="min-w-0 flex-1 rounded-[8px] border border-border bg-background px-3.5 py-2.5 text-[14px] text-foreground placeholder:text-muted-foreground focus:border-[#795548] focus:outline-none focus:ring-1 focus:ring-[#795548]"
            />
            <Button type="submit" disabled={sending || !prompt.trim()}>
              <span>{sending ? "Thinking..." : "Send"}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.slice(0, 3).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => handleSend(sp)}
                disabled={sending}
                className="rounded-[8px] border border-border bg-background px-3 py-1 text-left text-[12px] font-medium text-foreground transition-colors hover:border-[#795548]"
              >
                {sp}
              </button>
            ))}
          </div>
        </footer>
      </Card>

      {/* Right Column: Suggested Workflows & Recent Sessions (4 of 12 cols) */}
      <div className="flex flex-col gap-6 lg:col-span-4">
        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground">
              Suggested prompts
            </h2>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setActiveId(null);
                setMessages([]);
                setAiError(null);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#795548] dark:text-[#DCC4AA]" />
              New session
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {SUGGESTED_PROMPTS.map((sp) => (
                <li key={sp}>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend(sp)}
                    className="w-full px-5 py-3 text-left text-[13px] text-foreground transition-colors hover:bg-muted/60"
                  >
                    {sp}
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold text-foreground">
              Recent sessions
            </h2>
          </CardHeader>
          <CardContent>
            {conversations.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No saved threads yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {conversations.map((c) => (
                  <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => loadChat(c.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-left transition-colors ${
                        activeId === c.id
                          ? "bg-[#F4E9DC] font-semibold text-[#382820] dark:bg-[#36281F] dark:text-[#F7F2E9]"
                          : "hover:bg-muted/60"
                      }`}
                    >
                      <span className="truncate text-[13px]">{c.title}</span>
                      <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                        {new Date(c.updated_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
