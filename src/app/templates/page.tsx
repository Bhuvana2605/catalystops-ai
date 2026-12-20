import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { TemplatesClient } from "@/components/templates/templates-client";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const { role } = await getActiveWorkspaceContext(session);

  return (
    <AppShell
      title="Templates"
      subtitle="Protected DevCatalyst operational checklists, 6-step template wizard, and custom template builder"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <TemplatesClient userRole={role} currentUserName={session.fullName} />
    </AppShell>
  );
}
