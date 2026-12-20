import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { EventDetailClient } from "@/components/events/event-detail-client";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const { role } = await getActiveWorkspaceContext(session);

  return (
    <AppShell
      title="Event Detail"
      subtitle="Verified historical record and separated internal operational links"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <EventDetailClient eventId={id} userRole={role} />
    </AppShell>
  );
}
