import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { applyTemplateToProject } from "@/lib/data/repository";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !body.templateId) {
    return NextResponse.json(
      { error: "templateId and selectedTaskIds are required" },
      { status: 400 }
    );
  }

  try {
    const result = await applyTemplateToProject(session, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to apply template";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
