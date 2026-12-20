import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  createCustomTemplate,
  duplicateTemplate,
  listTemplates,
  saveProjectAsTemplate,
} from "@/lib/data/repository";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const templates = await listTemplates(session);
  return NextResponse.json({ templates });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    if (body.action === "duplicate") {
      const tpl = await duplicateTemplate(
        session,
        String(body.sourceTemplateId || ""),
        body.name ? String(body.name) : undefined
      );
      return NextResponse.json({ template: tpl }, { status: 201 });
    }

    if (body.action === "save_from_project") {
      const tpl = await saveProjectAsTemplate(
        session,
        String(body.projectId || ""),
        String(body.name || ""),
        Boolean(body.is_shared)
      );
      return NextResponse.json({ template: tpl }, { status: 201 });
    }

    const tpl = await createCustomTemplate(session, {
      name: String(body.name || "").trim(),
      description: String(body.description || ""),
      category: String(body.category || "Custom Operations"),
      applicable_event_types: Array.isArray(body.applicable_event_types)
        ? body.applicable_event_types
        : ["Workshop"],
      owner_placeholders: Array.isArray(body.owner_placeholders)
        ? body.owner_placeholders
        : [],
      timeline_guide: Array.isArray(body.timeline_guide) ? body.timeline_guide : [],
      completion_rules: Array.isArray(body.completion_rules)
        ? body.completion_rules
        : [],
      completion_checklist: Array.isArray(body.completion_checklist)
        ? body.completion_checklist
        : [],
      is_shared: Boolean(body.is_shared),
      is_ai_generated: Boolean(body.is_ai_generated),
      phases: Array.isArray(body.phases) ? body.phases : [],
    });
    return NextResponse.json({ template: tpl }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save template";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
