import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  createTeam,
  getTeamOverview,
  inviteWorkspaceMember,
  revokeInvitation,
  updateMemberRoleAndTeams,
  updateWorkspaceSettings,
} from "@/lib/data/repository";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const overview = await getTeamOverview(session);
  return NextResponse.json(overview);
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    if (body.action === "create_team") {
      if (!body.name || typeof body.name !== "string") {
        return NextResponse.json({ error: "Team name is required" }, { status: 400 });
      }
      const team = await createTeam(session, {
        name: body.name,
        description: body.description ?? null,
      });
      return NextResponse.json({ team }, { status: 201 });
    }

    if (!body.email || typeof body.email !== "string") {
      return NextResponse.json({ error: "Invitation email is required" }, { status: 400 });
    }
    const invitation = await inviteWorkspaceMember(session, {
      email: body.email,
      role: body.role || "Team Member",
      team_ids: Array.isArray(body.team_ids) ? body.team_ids : [],
    });
    return NextResponse.json({ invitation }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed team action";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    if (body.action === "update_workspace") {
      const workspace = await updateWorkspaceSettings(session, {
        name: body.name,
        timezone: body.timezone,
        default_sender_email: body.default_sender_email,
        default_cc_email: body.default_cc_email,
      });
      return NextResponse.json({ workspace });
    }

    if (!body.memberId) {
      return NextResponse.json({ error: "memberId is required" }, { status: 400 });
    }
    const member = await updateMemberRoleAndTeams(session, String(body.memberId), {
      role: body.role,
      team_ids: body.team_ids,
      title: body.title,
      status: body.status,
    });
    return NextResponse.json({ member });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed update";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const invitationId = request.nextUrl.searchParams.get("invitationId");
  if (!invitationId) {
    return NextResponse.json({ error: "invitationId is required" }, { status: 400 });
  }

  try {
    await revokeInvitation(session, invitationId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed revoke";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Permission denied") ? 403 : 400 }
    );
  }
}
