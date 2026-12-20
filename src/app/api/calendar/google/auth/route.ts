import { NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getGoogleOAuthConfig, isGoogleCalendarConfigured } from "@/lib/env";

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!isGoogleCalendarConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Google Calendar OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured on the server. Use ICS Export or configure Google OAuth per setup instructions.",
      },
      { status: 503 }
    );
  }

  const { clientId, redirectUri } = getGoogleOAuthConfig();
  const state = Buffer.from(
    JSON.stringify({ uid: session.userId, ts: Date.now() })
  ).toString("base64url");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope:
      "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email",
    state,
  });

  return NextResponse.json({
    configured: true,
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  });
}
