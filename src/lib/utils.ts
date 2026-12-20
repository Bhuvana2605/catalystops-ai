import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  AnchorDateType,
  DataClassification,
  EventRecord,
  TaskRecord,
} from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function displayOrUnavailable(value: string | null | undefined): string {
  if (!value || value.trim().length === 0) {
    return "Not publicly available";
  }
  return value;
}

export function isTaskOverdue(
  task: Pick<TaskRecord, "due_date" | "status">,
  referenceDate = new Date()
): boolean {
  if (
    !task.due_date ||
    task.status === "Completed" ||
    task.status === "Not Applicable"
  ) {
    return false;
  }
  const todayStr = getKolkataDateString(referenceDate);
  return task.due_date < todayStr;
}

export function getKolkataDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function calculateProjectProgress(
  tasks: Array<Pick<TaskRecord, "status">>
): number {
  const applicable = tasks.filter((t) => t.status !== "Not Applicable");
  if (applicable.length === 0) return 0;
  const completed = applicable.filter((t) => t.status === "Completed").length;
  return Math.round((completed / applicable.length) * 100);
}

export function isEventMissingDetails(event: Partial<EventRecord>): boolean {
  if (event.is_community_folder) return false;
  const missingDate = !event.event_date && !event.start_at;
  const missingVenue = !event.venue || event.venue.trim().length === 0;
  const missingFormat = !event.event_format;
  const missingOutcomes = !event.outcomes || event.outcomes.trim().length === 0;
  return missingDate || missingVenue || missingFormat || missingOutcomes;
}

export function computeEventVerificationStatus(
  event: Partial<EventRecord>
): "Verified" | "Partial" | "Missing Details" {
  if (event.is_community_folder) return "Verified";
  const hasDate = Boolean(event.event_date || event.start_at);
  const hasVenue = Boolean(event.venue && event.venue.trim());
  const hasOutcomes = Boolean(event.outcomes && event.outcomes.trim());
  if (hasDate && hasVenue && hasOutcomes) return "Verified";
  if (hasDate || hasVenue || (event.associated_collaborators?.length ?? 0) > 0) {
    return "Partial";
  }
  return "Missing Details";
}

export function calculateAnchorDate(params: {
  anchorType: AnchorDateType;
  offsetDays: number | null;
  anchors: {
    event_start?: string | null;
    event_end?: string | null;
    registration_open?: string | null;
    registration_close?: string | null;
    submission_deadline?: string | null;
  };
}): string | null {
  if (params.anchorType === "manual" || params.offsetDays === null) {
    return null;
  }
  const anchorRaw = params.anchors[params.anchorType];
  if (!anchorRaw) return null;
  const datePart = anchorRaw.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setUTCDate(parsed.getUTCDate() + params.offsetDays);
  return parsed.toISOString().slice(0, 10);
}

export function normaliseOrgName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(simulated\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function extractDomain(urlOrWebsite: string | null | undefined): string | null {
  if (!urlOrWebsite || !urlOrWebsite.trim()) return null;
  try {
    const raw = urlOrWebsite.includes("://")
      ? urlOrWebsite.trim()
      : `https://${urlOrWebsite.trim()}`;
    const u = new URL(raw);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return urlOrWebsite.trim().toLowerCase().replace(/^www\./, "");
  }
}

export function normaliseEmail(email: string | null | undefined): string | null {
  if (!email || !email.trim()) return null;
  return email.trim().toLowerCase();
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "Not publicly available";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Not available";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getClassificationBadgeClass(classification: DataClassification): string {
  switch (classification) {
    case "Public Verified":
      return "bg-[#E8EFE2] text-[#283322] border-[#B8C5AD]/60 dark:bg-[#243020] dark:text-[#C5D4BA] dark:border-[#3D4E37]";
    case "Simulated":
      return "bg-[#F4E9DC] text-[#46291E] border-[#DCC4AA]/70 dark:bg-[#36281F] dark:text-[#E8D2BA] dark:border-[#543E30]";
    case "AI Generated":
      return "bg-[#EFE8DC] text-[#382820] border-[#795548]/35 dark:bg-[#3A2D26] dark:text-[#F0E2D6] dark:border-[#634B3E]";
    case "User Provided":
    default:
      return "bg-[#F7F2E9] text-[#796C63] border-[#E7DED2] dark:bg-[#2F2520] dark:text-[#C8B8AC] dark:border-[#473831]";
  }
}

export function getPriorityBadgeClass(priority: string): string {
  switch (priority) {
    case "Urgent":
      return "bg-[#F6E5DE] text-[#5C2A1E] border-[#DDB6A5]/80 dark:bg-[#3D221C] dark:text-[#F2C9BC] dark:border-[#5C352C]";
    case "High":
      return "bg-[#F4E9DC] text-[#46291E] border-[#DCC4AA]/80 dark:bg-[#36281F] dark:text-[#E8D2BA] dark:border-[#543E30]";
    case "Medium":
      return "bg-[#EFE8DC] text-[#30251F] border-[#E7DED2] dark:bg-[#332722] dark:text-[#E7DED2] dark:border-[#4A3B34]";
    default:
      return "bg-[#F7F2E9] text-[#796C63] border-[#E7DED2] dark:bg-[#2C221D] dark:text-[#C8B8AC] dark:border-[#42342E]";
  }
}

export function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "Completed":
    case "Confirmed":
    case "Approved":
    case "Verified":
    case "Active":
    case "Finalized":
    case "Publicly listed collaborator":
    case "Documented Event Partner":
    case "Documented Campus Partner":
    case "Documented Community Partner":
      return "bg-[#E8EFE2] text-[#283322] border-[#B8C5AD]/60 dark:bg-[#243020] dark:text-[#C5D4BA] dark:border-[#3D4E37]";
    case "In Progress":
    case "In Preparation":
    case "In Discussion":
    case "Sent":
    case "Response Received":
    case "Partial":
    case "Planning":
      return "bg-[#EFE8DC] text-[#382820] border-[#DCC4AA]/70 dark:bg-[#362922] dark:text-[#EAD8C7] dark:border-[#543E30]";
    case "Awaiting Approval":
    case "Pending Review":
    case "Under Review":
    case "Drafting":
    case "Follow-up Due":
    case "Opportunity Added":
    case "Draft":
      return "bg-[#F4E9DC] text-[#46291E] border-[#DCC4AA]/70 dark:bg-[#36281F] dark:text-[#E8D2BA] dark:border-[#543E30]";
    case "Blocked":
    case "Changes Requested":
    case "Declined":
    case "Cancelled":
    case "Missing Details":
      return "bg-[#F6E5DE] text-[#5C2A1E] border-[#DDB6A5]/80 dark:bg-[#3D221C] dark:text-[#F2C9BC] dark:border-[#5C352C]";
    case "Not Replied":
    case "Not Applicable":
    case "Closed":
    case "Archived":
    default:
      return "bg-[#F7F2E9] text-[#796C63] border-[#E7DED2] dark:bg-[#2F2520] dark:text-[#C8B8AC] dark:border-[#473831]";
  }
}
