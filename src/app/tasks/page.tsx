import { redirect } from "next/navigation";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getActiveWorkspaceContext } from "@/lib/data/repository";
import { AppShell } from "@/components/layout/app-shell";
import { TasksClient } from "@/components/tasks/tasks-client";

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ extract?: string }>;
}) {
  const session = await getWorkspaceSession();
  if (!session) redirect("/login");

  const [{ role }, resolved] = await Promise.all([
    getActiveWorkspaceContext(session),
    searchParams,
  ]);

  return (
    <AppShell
      title="Task Tracker"
      subtitle="Collaborative projects, accountable task ownership, dependencies, Kanban board, and AI task extraction"
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
    >
      <TasksClient
        openExtractDefault={resolved.extract === "1"}
        userRole={role}
        currentUserName={session.fullName}
      />
    </AppShell>
  );
}
