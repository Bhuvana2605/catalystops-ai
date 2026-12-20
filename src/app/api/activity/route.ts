import { NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { listActivityLogs } from "@/lib/data/repository";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const logs = await listActivityLogs(session);
  return NextResponse.json({ logs });
}
