import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { getGoogleOAuthConfig, isGoogleCalendarConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!isGoogleCalendarConfigured()) {
    return NextResponse.redirect(
      new URL("/calendar?gcal_error=not_configured", request.url)
    );
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(
      new URL("/calendar?gcal_error=missing_code", request.url)
    );
  }

  try {
    const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig();
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      return NextResponse.redirect(
        new URL("/calendar?gcal_error=token_exchange_failed", request.url)
      );
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userJson = await userRes.json().catch(() => ({}));

    const calListRes = await fetch(
      "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer",
      { headers: { Authorization: `Bearer ${tokenJson.access_token}` } }
    );
    const calListJson = await calListRes.json().catch(() => ({ items: [] }));
    const primaryCal =
      (calListJson.items ?? []).find((c: { primary?: boolean }) => c.primary) ??
      calListJson.items?.[0];

    if (session.mode === "supabase") {
      const supabase = await createServerSupabaseClient();
      const { workspace } = await getActiveWorkspaceContext(session);
      await supabase.from("calendar_connections").upsert(
        {
          workspace_id: workspace.id,
          user_id: session.userId,
          provider: "google",
          account_email: userJson.email ?? null,
          selected_calendar_id: primaryCal?.id ?? "primary",
          selected_calendar_name: primaryCal?.summary ?? "Primary Calendar",
          access_token_encrypted: tokenJson.access_token,
          refresh_token_encrypted: tokenJson.refresh_token ?? null,
          token_expires_at: tokenJson.expires_in
            ? new Date(Date.now() + Number(tokenJson.expires_in) * 1000).toISOString()
            : null,
          sync_status: "Connected",
        },
        { onConflict: "user_id,provider" }
      );
    }

    return NextResponse.redirect(new URL("/calendar?gcal=connected", request.url));
  } catch {
    return NextResponse.redirect(
      new URL("/calendar?gcal_error=callback_error", request.url)
    );
  }
}
