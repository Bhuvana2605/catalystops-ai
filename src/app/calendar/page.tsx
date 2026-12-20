import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";
import { CalendarClient } from "@/components/calendar/calendar-client";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  return (
    <AppShell
      title="Calendar"
      subtitle="Unified Asia/Kolkata schedule for verified events, task deadlines, milestones, outreach follow-ups, and optional Google Calendar sync"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <CalendarClient />
    </AppShell>
  );
}
