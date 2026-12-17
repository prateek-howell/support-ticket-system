import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardList,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHelpdesk } from "@/lib/helpdesk-context";
import { navigationRoles } from "@/pages/helpdesk/constants";

const navItems = [
  {
    label: "Dashboard",
    to: "/",
    icon: LayoutDashboard,
    roles: navigationRoles.dashboard,
  },
  {
    label: "My tickets",
    to: "/tickets",
    icon: ClipboardList,
    roles: navigationRoles.myTickets,
  },
  {
    label: "Ticket queue",
    to: "/tickets",
    icon: ClipboardList,
    roles: navigationRoles.ticketQueue,
  },
  {
    label: "Create request",
    to: "/tickets/new",
    icon: Plus,
    roles: navigationRoles.createRequest,
  },
  {
    label: "Reports & analytics",
    to: "/reports",
    icon: BarChart3,
    roles: navigationRoles.reports,
  },
  {
    label: "Master Data",
    to: "/master-data",
    icon: Database,
    roles: navigationRoles.masterData,
  },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings,
    roles: navigationRoles.settings,
  },
];

export function PortalShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    currentUser,
    notifications,
    globalSearch,
    setGlobalSearch,
    markNotificationRead,
    hydrated,
    authLoading,
    isAuthenticated,
    logout,
  } = useHelpdesk();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Redirect users who do not have a valid login session.
  useEffect(() => {
    if (!hydrated || authLoading) return;

    if (!isAuthenticated) {
      void navigate({ to: "/login", replace: true });
    }
  }, [hydrated, authLoading, isAuthenticated, navigate]);

  const unreadCount = notifications.filter((notice) => !notice.read).length;

  function searchTickets() {
    void navigate({ to: "/tickets" });
    setMenuOpen(false);
  }

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await logout();
      await navigate({ to: "/login", replace: true });
    } catch (error) {
      console.error("Logout failed:", error);

      window.alert(error instanceof Error ? error.message : "Unable to log out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  // Do not display protected application content before authentication.
  if (!hydrated || authLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto mb-3 size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Verifying your login session...</p>
        </div>
      </div>
    );
  }

  const filteredNav = navItems.filter((item) => item.roles.includes(currentUser.role));

  return (
    <div className="min-h-screen bg-background text-foreground md:flex">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(19rem,86vw)] flex-col bg-sidebar text-sidebar-foreground transition-transform md:static md:w-64 md:translate-x-0 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-5">
          <Link to="/" className="flex items-center gap-3" onClick={() => setMenuOpen(false)}>
            <span className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sm font-black text-sidebar-primary-foreground">
              H
            </span>
            <span>
              <span className="block text-sm font-bold leading-tight">HOWELL</span>
              <span className="mt-0.5 block text-[10px] uppercase tracking-normal text-sidebar-foreground/60">
                Service desk
              </span>
            </span>
          </Link>

          <Button
            aria-label="Close navigation"
            variant="ghost"
            size="icon"
            className="text-sidebar-foreground md:hidden"
            onClick={() => setMenuOpen(false)}
          >
            <X />
          </Button>
        </div>

        <div className="px-4 pt-6 pb-2 text-[10px] font-semibold uppercase tracking-normal text-sidebar-foreground/45">
          Workspace
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-5" aria-label="Main navigation">
          {filteredNav.map((item) => {
            const active =
              item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);

            const Icon = item.icon;

            return (
              <Button
                key={`${item.label}-${item.to}`}
                variant="ghost"
                asChild
                className={`h-10 w-full justify-start rounded-md px-3 text-sm font-medium ${
                  active
                    ? "bg-sidebar-accent text-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-primary"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                }`}
              >
                <Link to={item.to} onClick={() => setMenuOpen(false)}>
                  <Icon className="mr-2 size-4" />
                  <span>{item.label}</span>
                </Link>
              </Button>
            );
          })}

          {/* {currentUser.role !== "Employee" && (
            <div className="mt-7 border-t border-sidebar-border pt-5">
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-normal text-sidebar-foreground/45">
                Queue views
              </p>

              {[
                { label: "Pending tickets", icon: ClipboardList },
                { label: "Waiting tickets", icon: ClipboardList },
                { label: "High priority", icon: AlertTriangle },
                { label: "Overdue / escalated", icon: AlertTriangle },
                { label: "Resolved tickets", icon: CheckCircle2 },
              ].map(({ label, icon: Icon }) => (
                <Button
                  key={label}
                  variant="ghost"
                  asChild
                  className="h-9 w-full justify-start rounded-md px-3 text-xs text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                >
                  <Link
                    to="/tickets"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon className="mr-2 size-3.5" />
                    {label}
                  </Link>
                </Button>
              ))}
            </div>
          )} */}
        </nav>

        <div className="border-t border-sidebar-border p-4">
          <div className="flex items-center gap-3 rounded-md bg-sidebar-accent/70 p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary/15 text-xs font-bold text-sidebar-primary">
              {currentUser.name
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-sidebar-foreground">
                {currentUser.name}
              </p>
              <p className="truncate text-[10px] text-sidebar-foreground/60">{currentUser.role}</p>
            </div>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <Button
          aria-label="Close navigation overlay"
          variant="ghost"
          className="fixed inset-0 z-30 h-auto w-full rounded-none bg-foreground/30 p-0 hover:bg-foreground/30 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Button
            aria-label="Open navigation"
            variant="ghost"
            size="icon"
            className="shrink-0 md:hidden"
            onClick={() => setMenuOpen(true)}
          >
            <Menu />
          </Button>

          <div className="relative hidden max-w-md flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

            <Input
              aria-label="Search tickets"
              value={globalSearch}
              onChange={(event) => setGlobalSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") searchTickets();
              }}
              placeholder="Search tickets, requesters…"
              className="h-9 border-transparent bg-muted pl-9 shadow-none focus-visible:border-input"
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden min-w-40 text-right sm:block">
              <p className="text-xs font-semibold">{currentUser.name}</p>
              <p className="text-[10px] text-muted-foreground">{currentUser.role}</p>
            </div>

            <div className="hidden size-8 items-center justify-center rounded-full border border-border text-xs font-semibold sm:flex">
              {currentUser.name
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)}
            </div>

            <div className="relative">
              <Button
                aria-label="Notifications"
                variant="ghost"
                size="icon"
                onClick={() => setNotificationsOpen((open) => !open)}
                className="relative"
              >
                <Bell />

                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                    {unreadCount}
                  </span>
                )}
              </Button>

              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-30 w-[min(22rem,calc(100vw-2rem))] border border-border bg-popover text-popover-foreground shadow-lg">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <p className="text-sm font-semibold">Notifications</p>
                    <span className="text-xs text-muted-foreground">{unreadCount} unread</span>
                  </div>

                  <div className="max-h-80 overflow-y-auto">
                    {notifications.slice(0, 8).map((notice) => (
                      <Link
                        key={notice.id}
                        to="/tickets/$ticketId"
                        params={{ ticketId: notice.ticketId }}
                        onClick={() => {
                          markNotificationRead(notice.id);
                          setNotificationsOpen(false);
                        }}
                        className={`block border-b border-border px-4 py-3 last:border-0 hover:bg-muted ${
                          notice.read ? "opacity-70" : ""
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-1.5 size-2 shrink-0 rounded-full ${
                              notice.read ? "bg-muted-foreground/30" : "bg-primary"
                            }`}
                          />

                          <span className="min-w-0 flex-1">
                            {/* Notification title */}
                            <span className="block whitespace-normal break-words text-xs font-semibold">
                              {notice.title}
                            </span>

                            {/* Complete notification message */}
                            <span className="mt-1 block whitespace-normal break-words text-xs leading-5 text-muted-foreground">
                              {notice.detail}
                            </span>

                            {/* Notification date and time */}
                            <span className="mt-2 block text-[10px] text-muted-foreground">
                              {new Date(notice.createdAt).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                                hour12: false,
                              })}
                            </span>
                          </span>
                        </div>
                      </Link>
                    ))}

                    {notifications.length === 0 && (
                      <p className="p-5 text-sm text-muted-foreground">You're all caught up.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="gap-2"
            >
              <LogOut className="size-4" />
              {isLoggingOut ? "Logging out..." : "Logout"}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
