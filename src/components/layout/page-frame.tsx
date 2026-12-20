import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getWorkspaceSession } from "@/lib/auth/session";

export async function PageFrame({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const session = await getWorkspaceSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      isDemoUser={session.isDemoUser}
      userName={session.fullName}
      workspaceMode={session.mode}
      actions={actions}
    >
      {children}
    </AppShell>
  );
}
