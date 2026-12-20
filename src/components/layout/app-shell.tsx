"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import type { AppNotification } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

const PRIMARY_NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/tasks", label: "Task Tracker", icon: CheckCircle2 },
  { href: "/community-collabs", label: "Community Collabs", icon: Handshake },
  { href: "/templates", label: "Templates", icon: FolderKanban },
  { href: "/outreach", label: "Outreach", icon: Send },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
];

const SECONDARY_NAV_ITEMS = [
  { href: "/team", label: "Team Members", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

function getInitials(name?: string): string {
  if (!name) return "CO";
  const parts = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CO";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function AppShell({
  title,
  subtitle,
  isDemoUser,
  userName,
  workspaceMode,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  isDemoUser?: boolean;
  userName?: string;
  workspaceMode?: "supabase" | "demo";
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, toast } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const initials = getInitials(userName);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, pathname]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    toast({ title: "Signed out", variant: "info" });
    router.push("/login");
    router.refresh();
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (!q) return;
    router.push(`/?q=${encodeURIComponent(q)}`);
  };

  const isRouteActive = (href: string) => {
    if (href === "/") {
      return pathname === "/" || pathname.startsWith("/events");
    }
    return pathname.startsWith(href);
  };

  const renderNavLink = (
    item: (typeof PRIMARY_NAV_ITEMS)[number],
    isMobile: boolean
  ) => {
    const Icon = item.icon;
    const active = isRouteActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => isMobile && setMobileOpen(false)}
        title={collapsed && !isMobile ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-[8px] px-2.5 py-2 transition-colors duration-150",
          active
            ? "bg-[#4D392F] text-[13px] font-semibold text-[#F7F2E9]"
            : "text-[13px] font-normal text-[#C8B8AC] hover:bg-[#4D392F]/60 hover:text-[#F7F2E9]"
        )}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  const renderSidebarBody = (isMobile = false) => (
    <>
      <div className="flex flex-col gap-6 p-4">
        <div className="flex items-center justify-between gap-2 px-1.5 py-1">
          {(!collapsed || isMobile) && (
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#795548] font-editorial text-sm font-semibold text-[#FFFCF6]">
                C
              </span>
              <span className="truncate font-editorial text-[16px] font-medium text-[#F7F2E9]">
                CatalystOps
              </span>
            </Link>
          )}
          {!isMobile ? (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-[#C8B8AC] transition-colors hover:bg-[#4D392F] hover:text-[#F7F2E9]"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px]" />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-[#C8B8AC] hover:bg-[#4D392F] hover:text-[#F7F2E9]"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex flex-col gap-1" aria-label="Primary navigation">
          {(!collapsed || isMobile) && (
            <span className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-[0.04em] text-[#C8B8AC]/80">
              Operations
            </span>
          )}
          {PRIMARY_NAV_ITEMS.map((item) => renderNavLink(item, isMobile))}
        </nav>
      </div>

      <div className="flex flex-col gap-3 border-t border-[#4D392F] p-4">
        <nav className="flex flex-col gap-1" aria-label="Workspace administration">
          {SECONDARY_NAV_ITEMS.map((item) => renderNavLink(item, isMobile))}
        </nav>

        <div className="border-t border-[#4D392F] pt-3">
          {!collapsed || isMobile ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5 px-1">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DCC4AA] text-[11px] font-semibold text-[#382820]">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-[#F7F2E9]">
                    {userName || "Workspace Member"}
                  </p>
                  <p className="truncate text-[11px] text-[#C8B8AC]">
                    {workspaceMode === "supabase" ? "Shared Workspace" : "Portfolio Demo"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-[#4D392F] px-2.5 py-1.5 text-[11px] font-medium text-[#C8B8AC] transition-colors hover:bg-[#4D392F] hover:text-[#F7F2E9]"
              >
                <LogOut className="h-3 w-3" />
                Switch / Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignOut}
              title="Switch / Sign out"
              className="flex w-full justify-center rounded-[8px] p-2 text-[#C8B8AC] hover:bg-[#4D392F] hover:text-[#F7F2E9]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden shrink-0 flex-col justify-between border-r border-[#382820] bg-[#382820] text-[#F7F2E9] transition-[width] duration-200 lg:flex",
          collapsed ? "w-[72px]" : "w-[232px]"
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#382820]/45"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-[232px] flex-col justify-between bg-[#382820] text-[#F7F2E9]">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Header */}
        <header className="no-print sticky top-0 z-20 border-b border-border bg-background px-4 py-3 sm:px-7">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-border bg-card text-foreground hover:bg-muted lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-[18px] w-[18px]" />
              </button>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-muted-foreground">
                <Link href="/" className="text-[12px] font-medium hover:text-foreground">
                  CatalystOps
                </Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate text-[13px] font-semibold text-foreground">
                  {title}
                </span>
              </nav>
            </div>

            <div className="flex items-center gap-2.5">
              <form
                onSubmit={handleGlobalSearch}
                className="relative hidden w-56 items-center sm:flex lg:w-68"
              >
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search events directory..."
                  className="w-full rounded-[8px] border border-border bg-card py-1.5 pl-9 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-[#795548] focus:outline-none focus:ring-1 focus:ring-[#795548]"
                />
              </form>

              {/* In-app Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-border bg-card text-foreground transition-colors hover:bg-muted"
                  aria-label="Notifications"
                >
                  <Bell className="h-[17px] w-[17px]" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#795548] px-1 text-[10px] font-semibold text-[#FFFCF6]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-[12px] border border-border bg-card p-3 shadow-lg">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <span className="text-xs font-semibold">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#795548] hover:underline dark:text-[#DCC4AA]"
                        >
                          <Check className="h-3 w-3" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted-foreground">
                          No notifications right now.
                        </p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <Link
                            key={n.id}
                            href={n.link_href || "/"}
                            onClick={() => setNotifOpen(false)}
                            className={cn(
                              "block rounded-[8px] border p-2.5 text-xs transition-colors hover:bg-muted/60",
                              n.is_read
                                ? "border-border bg-background/40 text-muted-foreground"
                                : "border-[#DCC4AA] bg-[#F4E9DC]/50 text-foreground dark:border-[#543E30] dark:bg-[#36281F]/50"
                            )}
                          >
                            <p className="font-semibold">{n.title}</p>
                            <p className="mt-0.5 text-[11px]">{n.message}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {formatDateTime(n.created_at)}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-border bg-card text-foreground transition-colors hover:bg-muted"
                aria-label="Toggle light or dark theme"
                title="Toggle light or dark theme"
              >
                {theme === "dark" ? (
                  <Sun className="h-[17px] w-[17px]" />
                ) : (
                  <Moon className="h-[17px] w-[17px]" />
                )}
              </button>

              <Link
                href="/settings"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1.5 pr-2.5 transition-colors hover:bg-muted"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#382820] text-[11px] font-medium text-[#FFFCF6] dark:bg-[#DCC4AA] dark:text-[#30251F]">
                  {initials}
                </span>
                <span className="hidden text-[12px] font-medium text-foreground md:inline">
                  {isDemoUser ? "Demo" : (userName || "Profile").split(" ")[0]}
                </span>
              </Link>
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 px-4 py-6 sm:px-7 sm:py-8">
          <div className="mx-auto flex max-w-[1360px] flex-col gap-6">
            <section className="no-print flex flex-col justify-between gap-4 pb-1 md:flex-row md:items-end">
              <div className="flex max-w-2xl flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-editorial text-[24px] font-medium leading-[32px] tracking-[-0.25px] text-foreground sm:text-[30px] sm:leading-[38px] sm:tracking-[-0.4px]">
                    {title}
                  </h1>
                  {isDemoUser && (
                    <span className="rounded-full border border-[#DCC4AA] bg-[#F4E9DC] px-2.5 py-0.5 text-[11px] font-medium text-[#46291E] dark:border-[#543E30] dark:bg-[#36281F] dark:text-[#E8D2BA]">
                      Portfolio Demo Mode
                    </span>
                  )}
                </div>
                {subtitle && (
                  <p className="text-[14px] leading-[21px] text-muted-foreground">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  {actions}
                </div>
              )}
            </section>

            {children}
          </div>
        </main>

        <footer className="no-print border-t border-border bg-card/60 px-4 py-3 text-[11px] text-muted-foreground sm:px-7">
          <div className="mx-auto max-w-[1360px]">
            CatalystOps AI is an independent portfolio prototype inspired by
            DevCatalyst&apos;s publicly documented events and operational workflows. It
            is not claimed to be officially deployed by DevCatalyst. Demo operational
            records are clearly labelled simulated data.
          </div>
        </footer>
      </div>
    </div>
  );
}
