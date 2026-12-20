import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  listMeetingNotes,
  listReports,
  saveMeetingNote,
  saveReport,
} from "@/lib/data/repository";

const reportSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2).max(250),
  report_type: z.string().min(2).max(120),
  source_note_id: z.string().nullable().optional(),
  content_markdown: z.string().min(1).max(25000),
  verified_facts: z.array(z.string()).optional(),
  proposed_recommendations: z.array(z.string()).optional(),
  document_status: z.enum(["Draft", "Finalized", "Archived"]).optional(),
  data_classification: z.enum(["User Provided", "Simulated", "AI Generated"]).optional(),
  raw_notes: z.string().max(12000).optional(),
  meeting_date: z.string().nullable().optional(),
  participants: z.string().max(500).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [reports, meetingNotes] = await Promise.all([
    listReports(session),
    listMeetingNotes(session),
  ]);
  return NextResponse.json({ reports, meetingNotes });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid report payload" }, { status: 400 });
  }

  let noteId = parsed.data.source_note_id ?? null;
  if (!noteId && parsed.data.raw_notes && parsed.data.raw_notes.trim().length > 0) {
    const savedNote = await saveMeetingNote(session, {
      title: parsed.data.title,
      raw_notes: parsed.data.raw_notes,
      meeting_date: parsed.data.meeting_date ?? null,
      participants: parsed.data.participants ?? null,
      data_classification: "User Provided",
    });
    noteId = savedNote.id;
  }

  const report = await saveReport(session, {
    id: parsed.data.id,
    title: parsed.data.title,
    report_type: parsed.data.report_type,
    source_note_id: noteId,
    content_markdown: parsed.data.content_markdown,
    verified_facts: parsed.data.verified_facts ?? [],
    proposed_recommendations: parsed.data.proposed_recommendations ?? [],
    document_status: parsed.data.document_status ?? "Draft",
    data_classification: parsed.data.data_classification ?? "AI Generated",
  });

  return NextResponse.json({ report }, { status: 201 });
}
