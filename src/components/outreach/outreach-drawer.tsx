"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  History,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import {
  AIUnavailableBanner,
  Badge,
  Button,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import {
  OUTREACH_EMAIL_TYPES,
  OUTREACH_STATUSES,
  type OutreachEmailType,
  type OutreachOutcome,
  type OutreachRecord,
  type OutreachStatus,
  type WorkspaceMemberRecord,
  type WorkspaceRole,
} from "@/lib/types";
import { formatDateTime, getStatusBadgeClass } from "@/lib/utils";

export function OutreachDetailDrawer({
  record,
  members,
  userRole,
  currentUserName,
  defaultSenderEmail,
  defaultCcEmail,
  onClose,
  onUpdated,
}: {
  record: OutreachRecord;
  members: WorkspaceMemberRecord[];
  userRole: WorkspaceRole;
  currentUserName: string;
  defaultSenderEmail: string;
  defaultCcEmail: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { toast } = useApp();
  const isAdmin = userRole === "Admin";

  const [subject, setSubject] = useState(record.email_subject);
  const [body, setBody] = useState(record.email_body);
  const [recipientEmail, setRecipientEmail] = useState(
    record.recipient_email || record.business_email || ""
  );
  const [senderEmail, setSenderEmail] = useState(
    record.sender_email_account || defaultSenderEmail
  );
  const [assignedSender, setAssignedSender] = useState(
    record.assigned_sender_name || ""
  );
  const [ccText, setCcText] = useState(
    (record.cc_addresses.length ? record.cc_addresses : [defaultCcEmail]).join(", ")
  );
  const [supportingLinks, setSupportingLinks] = useState(
    record.supporting_document_links.join(", ")
  );
  const [approvalComments, setApprovalComments] = useState(
    record.approval_comments || ""
  );
  const [nextFollowUp, setNextFollowUp] = useState(record.next_follow_up_date || "");
  const [lastResponseDate, setLastResponseDate] = useState(
    record.last_response_date || ""
  );
  const [responseSummary, setResponseSummary] = useState(
    record.response_summary || ""
  );
  const [status, setStatus] = useState<OutreachStatus>(record.status);
  const [outcome, setOutcome] = useState<OutreachOutcome>(record.outcome);
  const [internalNotes, setInternalNotes] = useState(record.internal_notes || "");

  const [saving, setSaving] = useState(false);
  const [aiType, setAiType] = useState<OutreachEmailType>("Partnership outreach");
  const [aiTone, setAiTone] = useState("Professional & Warm");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAiDraft, setUsedAiDraft] = useState(false);

  const patchRecord = async (
    action?:
      | "save_draft"
      | "submit_for_approval"
      | "approve"
      | "request_changes"
      | "record_sent"
      | "update_outcome",
    extra?: Record<string, unknown>
  ) => {
    setSaving(true);
    try {
      const ccList = ccText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const links = supportingLinks
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch(`/api/outreach/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          email_subject: subject,
          email_body: body,
          recipient_email: recipientEmail || null,
          sender_email_account: senderEmail || null,
          assigned_sender_name: assignedSender || null,
          cc_addresses: ccList,
          supporting_document_links: links,
          approval_comments: approvalComments || null,
          next_follow_up_date: nextFollowUp || null,
          last_response_date: lastResponseDate || null,
          response_summary: responseSummary || null,
          status,
          outcome,
          internal_notes: internalNotes || null,
          is_ai_draft: usedAiDraft,
          ...extra,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Action failed", description: json.error, variant: "error" });
        return;
      }
      toast({
        title:
          action === "approve"
            ? "Draft approved (not yet marked sent)"
            : action === "record_sent"
            ? "Sent date and sender recorded"
            : action === "submit_for_approval"
            ? "Submitted for Admin approval"
            : "Outreach record saved",
        variant: "success",
      });
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleAiDraft = async () => {
    setAiGenerating(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/outreach-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailType: aiType,
          organisationName: record.organisation_name,
          organisationWebsite: record.organisation_website,
          industry: record.industry,
          pointOfContact: record.point_of_contact,
          contactDesignation: record.contact_designation,
          outreachPurpose: record.outreach_purpose,
          collaborationDetails: record.collaboration_details,
          eventContext: record.related_label,
          senderEmail,
          defaultCc: defaultCcEmail,
          tone: aiTone,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAiError(json.message || json.error || "Unable to draft email.");
        return;
      }
      setSubject(json.draft.subject);
      setBody(json.draft.body);
      if (json.draft.recommended_cc?.length) {
        setCcText(json.draft.recommended_cc.join(", "));
      }
      setUsedAiDraft(true);
      toast({
        title: "AI draft generated for review",
        description: "Review and edit before saving or submitting for approval.",
        variant: "info",
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCopyEmail = async () => {
    const full = `To: ${recipientEmail}\nCC: ${ccText}\nSubject: ${subject}\n\n${body}`;
    await navigator.clipboard.writeText(full);
    toast({
      title: "Email copied to clipboard",
      description: "Remember to click 'Record Sent' after you actually send it.",
      variant: "info",
    });
  };

  const mailtoUrl = `mailto:${encodeURIComponent(
    recipientEmail
  )}?cc=${encodeURIComponent(ccText)}&subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#382820]/40">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={getStatusBadgeClass(record.status)}>{record.status}</Badge>
              <Badge className={getStatusBadgeClass(record.approval_status)}>
                Approval: {record.approval_status}
              </Badge>
              <Badge className={getStatusBadgeClass(record.outcome)}>
                Outcome: {record.outcome}
              </Badge>
            </div>
            <h2 className="mt-2 font-editorial text-lg font-medium">
              {record.organisation_name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {record.point_of_contact || "No contact named"}
              {record.contact_designation ? ` · ${record.contact_designation}` : ""}
              {record.business_email ? ` · ${record.business_email}` : ""}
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

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[13px]">
          {/* Provenance & Responsibility Split */}
          <div className="grid gap-2 rounded-[8px] border border-border bg-background/50 p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">Added by:</span>{" "}
              <strong>{record.added_by_name || "Unknown"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Drafted by:</span>{" "}
              <strong>{record.drafted_by_name || "Unknown"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Approved by:</span>{" "}
              <strong>{record.admin_reviewer_name || "Pending"}</strong>
            </div>
          </div>

          {/* AI Outreach Assistant */}
          <div className="space-y-2.5 rounded-[10px] border border-[#DCC4AA] bg-[#F4E9DC]/40 p-3.5 dark:border-[#543E30] dark:bg-[#36281F]/40">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-[#795548]" /> AI Outreach Assistant
              </span>
              <span className="text-[11px] text-muted-foreground">
                Drafts only — never sends automatically
              </span>
            </div>
            {aiError && <AIUnavailableBanner message={aiError} />}
            <div className="flex flex-wrap gap-2">
              <Select
                value={aiType}
                onChange={(e) => setAiType(e.target.value as OutreachEmailType)}
                className="flex-1 py-1.5 text-xs"
              >
                {OUTREACH_EMAIL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
              <Input
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value)}
                placeholder="Tone"
                className="w-40 py-1.5 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={aiGenerating}
                onClick={handleAiDraft}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiGenerating ? "Drafting..." : "Generate Draft"}
              </Button>
            </div>
          </div>

          {/* Email Composer & Responsibility Fields */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Assigned Sender</label>
              <Select
                value={assignedSender}
                onChange={(e) => setAssignedSender(e.target.value)}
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
              <label className="mb-1 block text-xs font-medium">Sender Email Account</label>
              <Input
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="partnerships@devcatalyst.in"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Recipient Email</label>
              <Input
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">CC (comma-separated)</label>
              <Input value={ccText} onChange={(e) => setCcText(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Email Subject</label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Email Body</label>
              <Textarea
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Supporting Document Links (comma-separated)
              </label>
              <Input
                value={supportingLinks}
                onChange={(e) => setSupportingLinks(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          {/* Workflow Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border bg-background/50 p-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => patchRecord("save_draft")}
            >
              Save Draft
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => patchRecord("submit_for_approval")}
            >
              Submit for Approval
            </Button>

            {isAdmin && (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={() => patchRecord("approve")}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Approve Draft
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={saving}
                  onClick={() => patchRecord("request_changes")}
                >
                  Request Changes
                </Button>
              </>
            )}

            {(record.approval_status === "Approved" || isAdmin) && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyEmail}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Email
                </Button>
                <a
                  href={mailtoUrl}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                >
                  <Mail className="h-3.5 w-3.5" /> Open Mail App
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={saving}
                  onClick={() =>
                    patchRecord("record_sent", {
                      actual_sender_name: assignedSender || currentUserName,
                      actual_sent_date: new Date().toISOString(),
                    })
                  }
                >
                  <Send className="h-3.5 w-3.5" /> Record Sent
                </Button>
              </>
            )}
          </div>

          {/* Admin Approval Comment & Follow-up / Outcome Tracking */}
          <div className="grid gap-3 rounded-[10px] border border-border p-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Admin Reviewer Comments
              </label>
              <Input
                disabled={!isAdmin}
                value={approvalComments}
                onChange={(e) => setApprovalComments(e.target.value)}
                placeholder="Reviewer feedback or approval notes..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Outreach Status</label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as OutreachStatus)}
              >
                {OUTREACH_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Relationship Outcome</label>
              <Select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as OutreachOutcome)}
              >
                <option value="Open">Open</option>
                <option value="In Discussion">In Discussion</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Declined">Declined</option>
                <option value="Closed">Closed</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Next Follow-up Date</label>
              <Input
                type="date"
                value={nextFollowUp}
                onChange={(e) => setNextFollowUp(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Last Response Date</label>
              <Input
                type="date"
                value={lastResponseDate}
                onChange={(e) => setLastResponseDate(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Response Summary</label>
              <Input
                value={responseSummary}
                onChange={(e) => setResponseSummary(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Internal Notes</label>
              <Textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between sm:col-span-2">
              <div className="text-[11px] text-muted-foreground">
                {record.actual_sent_date
                  ? `Sent on ${formatDateTime(record.actual_sent_date)} by ${
                      record.actual_sender_name || "Assigned Sender"
                    }`
                  : "Not yet marked sent"}
              </div>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => patchRecord("update_outcome")}
              >
                <Check className="h-3.5 w-3.5" /> Save Tracking Fields
              </Button>
            </div>
          </div>

          {/* Audit & Draft History */}
          <div className="space-y-2 rounded-[10px] border border-border p-3.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold">
              <History className="h-3.5 w-3.5" /> Approval & Draft History
            </p>
            {record.history.length === 0 ? (
              <p className="text-muted-foreground">No status changes recorded yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {record.history.map((h) => (
                  <li key={h.id} className="border-b border-border pb-1.5 last:border-0">
                    <span className="font-semibold">{h.actor_name}</span> ·{" "}
                    <span>{h.action.replace(/_/g, " ")}</span>{" "}
                    {h.new_status && <Badge className="ml-1 text-[10px]">{h.new_status}</Badge>}
                    {h.comments && <p className="text-[11px] text-muted-foreground">{h.comments}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
