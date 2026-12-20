import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";
import { TeamClient } from "@/components/team/team-client";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  return (
    <AppShell
      title="Team Members"
      subtitle="Shared workspace membership, configurable functional teams, email invitations, and role-based access control"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <TeamClient />
    </AppShell>
  );
}
