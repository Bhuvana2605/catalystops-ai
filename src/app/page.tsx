import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const { role } = await getActiveWorkspaceContext(session);
  const resolved = await searchParams;

  return (
    <AppShell
      title="Overview"
      subtitle="Historical DevCatalyst event portfolio, verified community metrics, and daily operations overview"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <DashboardClient initialQuery={resolved.q ?? ""} userRole={role} />
    </AppShell>
  );
}
