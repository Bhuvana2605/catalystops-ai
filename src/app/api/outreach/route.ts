import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  checkOutreachDuplicates,
  createOutreachRecord,
  listOutreachRecords,
} from "@/lib/data/repository";
import { OUTREACH_STATUSES } from "@/lib/types";

const createOutreachSchema = z.object({
  organisation_name: z.string().trim().min(1).max(200),
  organisation_website: z.string().max(300).nullable().optional(),
  industry: z.string().max(150).nullable().optional(),
  public_profile_url: z.string().max(300).nullable().optional(),
  point_of_contact: z.string().max(200).nullable().optional(),
  contact_designation: z.string().max(200).nullable().optional(),
  business_email: z.string().max(200).nullable().optional(),
  contact_source_url: z.string().max(300).nullable().optional(),
  outreach_purpose: z.string().trim().min(2).max(500),
  related_event_id: z.string().nullable().optional(),
  related_project_id: z.string().nullable().optional(),
  related_label: z.string().max(250).nullable().optional(),
  collaboration_details: z.string().max(2000).nullable().optional(),
  drafted_by_name: z.string().max(150).nullable().optional(),
  assigned_sender_name: z.string().max(150).nullable().optional(),
  sender_email_account: z.string().max(200).nullable().optional(),
  recipient_email: z.string().max(200).nullable().optional(),
  cc_addresses: z.array(z.string()).optional(),
  email_subject: z.string().max(300).optional(),
  email_body: z.string().max(10000).optional(),
  supporting_document_links: z.array(z.string()).optional(),
  next_follow_up_date: z.string().nullable().optional(),
  status: z.enum(OUTREACH_STATUSES as [string, ...string[]]).optional(),
  internal_notes: z.string().max(2000).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const records = await listOutreachRecords(session);
  return NextResponse.json({ records });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createOutreachSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid outreach payload" },
      { status: 400 }
    );
  }

  const duplicates = await checkOutreachDuplicates(session, {
    organisation_name: parsed.data.organisation_name,
    organisation_website: parsed.data.organisation_website,
    business_email: parsed.data.business_email,
    point_of_contact: parsed.data.point_of_contact,
  });

  if (duplicates.length > 0 && !body?.confirmDuplicateOverride) {
    return NextResponse.json(
      {
        warning: "Potential duplicate outreach record detected.",
        duplicates,
        requiresConfirmation: true,
      },
      { status: 409 }
    );
  }

  const record = await createOutreachRecord(
    session,
    parsed.data as Parameters<typeof createOutreachRecord>[1]
  );
  return NextResponse.json({ record, duplicates }, { status: 201 });
}
