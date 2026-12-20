import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { listNotifications, markNotificationRead } from "@/lib/data/repository";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const notifications = await listNotifications(session);
  return NextResponse.json({ notifications });
}

export async function PATCH(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  await markNotificationRead(session, body?.id ? String(body.id) : undefined);
  return NextResponse.json({ ok: true });
}
