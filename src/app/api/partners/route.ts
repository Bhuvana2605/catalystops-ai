import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import { createPartner, listPartners } from "@/lib/data/repository";

const createPartnerSchema = z.object({
  organisation_name: z.string().trim().min(2).max(200),
  organisation_category: z.string().max(150).nullable().optional(),
  relationship_type: z.string().max(150).optional(),
  website_url: z.string().max(400).nullable().optional(),
  collaboration_interest: z.string().max(200).nullable().optional(),
  pipeline_stage: z
    .enum([
      "Potential partner",
      "Outreach drafted",
      "Contacted",
      "Discussion",
      "Proposal shared",
      "Confirmed",
      "Completed",
      "On hold",
    ])
    .nullable()
    .optional(),
  last_interaction_date: z.string().nullable().optional(),
  next_follow_up_date: z.string().nullable().optional(),
  assigned_responsibility: z.string().max(150).nullable().optional(),
  notes: z.string().max(3000).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const partners = await listPartners(session);
  return NextResponse.json({ partners });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createPartnerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid partner payload" }, { status: 400 });
  }

  const partner = await createPartner(session, {
    ...parsed.data,
    data_classification: "User Provided",
  });
  return NextResponse.json({ partner }, { status: 201 });
}
