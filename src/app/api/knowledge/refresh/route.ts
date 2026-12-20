import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { logActivity, previewSourceRefresh } from "@/lib/data/repository";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const preview = await previewSourceRefresh(session);
  return NextResponse.json(preview);
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (body?.confirm !== true) {
    return NextResponse.json(
      { error: "Explicit confirmation required before applying refresh." },
      { status: 400 }
    );
  }

  const preview = await previewSourceRefresh(session);
  const changedCount = preview.items.filter((i) => i.changeType !== "unchanged").length;

  await logActivity(session, {
    action_type: "knowledge_refresh_verified",
    entity_type: "knowledge_base",
    entity_title: "Manual Public Source Refresh Check",
    details: `Checked ${preview.items.length} verified records (${changedCount} pending updates). Public records remain intact.`,
    data_classification: "Public Verified",
  });

  return NextResponse.json({ ok: true, preview });
}
