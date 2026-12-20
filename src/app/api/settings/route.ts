import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  getProfile,
  listActivityLogs,
  listEvents,
  listKnowledgeSources,
  listOutreachRecords,
  listProjects,
  listTasks,
  resetDemoWorkspace,
  updateProfile,
} from "@/lib/data/repository";
import {
  getGeminiModelName,
  isGeminiConfigured,
  isGoogleCalendarConfigured,
  isSupabaseConfigured,
} from "@/lib/env";

const profilePatchSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role_title: z.string().trim().min(2).max(150).optional(),
  organisation: z.string().trim().min(2).max(200).optional(),
  theme_preference: z.enum(["light", "dark", "system"]).optional(),
});

export async function GET(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (request.nextUrl.searchParams.get("export") === "1") {
    const [profile, events, projects, tasks, outreach, activityLogs] =
      await Promise.all([
        getProfile(session),
        listEvents(session),
        listProjects(session),
        listTasks(session),
        listOutreachRecords(session),
        listActivityLogs(session),
      ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      disclaimer:
        "CatalystOps AI is an independent portfolio prototype inspired by publicly available DevCatalyst information. Demo operational records are simulated.",
      profile,
      events,
      projects,
      tasks,
      outreach,
      activityLogs,
    });
  }

  const [profile, sources] = await Promise.all([
    getProfile(session),
    listKnowledgeSources(session),
  ]);

  return NextResponse.json({
    profile,
    sources,
    config: {
      aiConfigured: isGeminiConfigured(),
      geminiModel: getGeminiModelName(),
      googleCalendarConfigured: isGoogleCalendarConfigured(),
      supabaseConfigured: isSupabaseConfigured(),
      workspaceMode: session.mode,
      isDemoUser: session.isDemoUser,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile fields" }, { status: 400 });
  }

  const profile = await updateProfile(session, parsed.data);
  return NextResponse.json({ profile });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (body?.action === "reset_demo") {
    await resetDemoWorkspace(session);
    return NextResponse.json({
      ok: true,
      message: "Demo workspace reset to initial state.",
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
