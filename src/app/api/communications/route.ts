import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import { listCommunications, saveCommunication } from "@/lib/data/repository";

const commSchema = z.object({
  id: z.string().optional(),
  communication_type: z.string().min(2).max(120),
  tone: z.string().min(2).max(100).default("Professional & Warm"),
  purpose: z.string().max(2000).nullable().optional(),
  related_event_id: z.string().nullable().optional(),
  related_partner_id: z.string().nullable().optional(),
  related_label: z.string().max(250).nullable().optional(),
  to_addresses: z.array(z.string()).default([]),
  cc_addresses: z.array(z.string()).default([]),
  subject: z.string().min(1).max(300),
  body: z.string().min(1).max(12000),
  document_status: z.enum(["Draft", "Reviewed", "Archived"]).default("Draft"),
  data_classification: z.enum(["User Provided", "Simulated", "AI Generated"]).default("User Provided"),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const communications = await listCommunications(session);
  return NextResponse.json({ communications });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = commSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid communication draft" }, { status: 400 });
  }

  const saved = await saveCommunication(session, {
    ...parsed.data,
    purpose: parsed.data.purpose ?? null,
    related_event_id: parsed.data.related_event_id ?? null,
    related_partner_id: parsed.data.related_partner_id ?? null,
    related_label: parsed.data.related_label ?? null,
  });
  return NextResponse.json({ communication: saved }, { status: 201 });
}
