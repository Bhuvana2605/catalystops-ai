import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { checkOutreachDuplicates } from "@/lib/data/repository";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !body.organisation_name) {
    return NextResponse.json({ duplicates: [] });
  }

  const duplicates = await checkOutreachDuplicates(session, {
    organisation_name: String(body.organisation_name),
    organisation_website: body.organisation_website
      ? String(body.organisation_website)
      : null,
    business_email: body.business_email ? String(body.business_email) : null,
    point_of_contact: body.point_of_contact ? String(body.point_of_contact) : null,
    excludeId: body.excludeId ? String(body.excludeId) : undefined,
  });

  return NextResponse.json({ duplicates });
}
