"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Btn, Card, H } from "@/components/ui";
import { HOME_FOR_ROLE, PORTAL_NAV } from "@/lib/portal/nav";
import { listNotifications } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import type { Role } from "@/lib/hiring/types";

const ROLE_LABEL: Record<Role, string> = { candidate: "Candidate", hr: "Recruiter", freelance: "Freelance recruiter", client: "Client", admin: "Admin" };

/** Shown when NEXT_PUBLIC_SUPABASE_* are missing. The personal prep app keeps working without it. */
export function PortalNotConfigured() {
  return (
    <Card className="mx-auto max-w-xl space-y-2">
      <H>Hiring portal</H>
      <p className="text-sm">The hiring portal needs a Supabase project. Set <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (see <code className="font-mono text-xs">.env.example</code>), then apply the SQL in <code className="font-mono text-xs">supabase/migrations</code>.</p>
      <p className="text-xs text-muted">Your prep data in this browser is unaffected.</p>
    </Card>
  );
}

/** Blocks a page unless the signed-in user has one of the allowed roles. RLS is the real boundary; this is UX. */
export function RoleGate({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const s = usePortalSession();
  const router = useRouter();

  useEffect(() => {
    if (!s.loading && s.configured && !s.userId) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [s.loading, s.configured, s.userId, router]);

  if (!s.configured) return <PortalNotConfigured />;
  if (s.loading || !s.userId) return <p className="p-6 text-sm text-muted">Loading…</p>;
  if (!s.role || !allow.includes(s.role)) {
    return (
      <Card className="mx-auto max-w-xl space-y-2">
        <H>Not available for your account</H>
        <p className="text-sm text-muted">This page is for {allow.map((r) => ROLE_LABEL[r]).join(" or ")} accounts. You are signed in as {s.role ? ROLE_LABEL[s.role] : "a user without a role"}.</p>
        <Link href="/portal" className="text-sm underline">Go to your home</Link>
      </Card>
    );
  }
  if (s.role === "hr" && !s.membership) {
    return (
      <Card className="mx-auto max-w-xl space-y-2">
        <H>No company linked</H>
        <p className="text-sm text-muted">Your recruiter account is not linked to a company yet. Ask a teammate for an invite code, or contact the platform admin.</p>
      </Card>
    );
  }
  return <>{children}</>;
}

function NotificationBell() {
  const s = usePortalSession();
  const [unread, setUnread] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    if (!s.userId) return;
    let alive = true;
    listNotifications(s.userId, 50)
      .then((rows) => { if (alive) setUnread(rows.filter((r) => !r.read_at).length); })
      .catch(() => { if (alive) setUnread(0); });
    return () => { alive = false; };
  }, [s.userId, pathname]);

  return (
    <Link href="/portal/notifications" className="relative rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-panel2 hover:text-fg" aria-label={`Notifications, ${unread} unread`}>
      Notifications
      {unread > 0 && <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">{unread}</span>}
    </Link>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  const s = usePortalSession();
  const pathname = usePathname();
  const items = s.role ? PORTAL_NAV[s.role] : [];
  const home = s.role ? HOME_FOR_ROLE[s.role] : "/portal";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-panel/80 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href={home} className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent-grad text-sm font-extrabold text-white">H</span>
            <span className="leading-tight">
              <span className="block text-sm font-bold">Hiring Portal</span>
              <span className="block font-mono text-[11px] tracking-widest text-accent-2">{s.role ? ROLE_LABEL[s.role].toUpperCase() : "INTERVIEWOS"}</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {s.userId && <NotificationBell />}
            {s.userId ? (
              <Btn variant="ghost" onClick={() => void s.signOut()}>Sign out</Btn>
            ) : (
              <Link href="/login" className="rounded-lg px-3 py-2 text-[13px] font-semibold text-muted hover:bg-panel2 hover:text-fg">Sign in</Link>
            )}
          </div>
        </div>
        {items.length > 0 && (
          <nav aria-label="Portal" className="mx-auto mt-3 flex max-w-6xl gap-1 overflow-x-auto">
            {items.map((n) => {
              const active = pathname === n.href || (n.href !== home && pathname.startsWith(n.href));
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${active ? "bg-accent/15 text-fg ring-1 ring-accent/30" : "text-muted hover:bg-panel2 hover:text-fg"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
