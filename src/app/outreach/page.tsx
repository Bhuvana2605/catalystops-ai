import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { OutreachClient } from "@/components/outreach/outreach-client";

export const dynamic = "force-dynamic";

export default async function OutreachPage() {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const { role, workspace } = await getActiveWorkspaceContext(session);

  return (
    <AppShell
      title="Outreach"
      subtitle="Centralised partnership tracker, email drafts, Admin approval workflow, duplicate prevention, and AI drafting"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <OutreachClient
        userRole={role}
        currentUserName={session.fullName}
        defaultSenderEmail={workspace.default_sender_email}
        defaultCcEmail={workspace.default_cc_email}
      />
    </AppShell>
  );
}
