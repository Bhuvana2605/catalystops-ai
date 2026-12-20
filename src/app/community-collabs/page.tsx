import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { CommunityCollabsClient } from "@/components/community-collabs/community-collabs-client";

export const dynamic = "force-dynamic";

export default async function CommunityCollabsPage() {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const { workspace } = await getActiveWorkspaceContext(session);

  return (
    <AppShell
      title="Community Collabs"
      subtitle="Sheet-style tracker for incoming community collaboration requests, poster shares, response status, and WhatsApp or Google Doc links"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <CommunityCollabsClient
        defaultEmail={workspace.default_sender_email || "partnerships@devcatalyst.in"}
        currentUserName={session.fullName}
      />
    </AppShell>
  );
}
