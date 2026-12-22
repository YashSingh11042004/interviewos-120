"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, H } from "@/components/ui";
import { PortalNotConfigured } from "@/components/portal/PortalShell";
import { HOME_FOR_ROLE } from "@/lib/portal/nav";
import { usePortalSession } from "@/lib/hiring/session";

/** Sends each signed-in user to the home for their role. */
export default function PortalIndex() {
  const s = usePortalSession();
  const router = useRouter();

  useEffect(() => {
    if (s.loading || !s.configured) return;
    if (!s.userId) router.replace("/login?next=/portal");
    else if (s.role) router.replace(HOME_FOR_ROLE[s.role]);
  }, [s.loading, s.configured, s.userId, s.role, router]);

  if (!s.configured) return <PortalNotConfigured />;
  if (!s.loading && s.userId && !s.role) {
    return (
      <Card className="mx-auto max-w-xl space-y-2">
        <H>Account setup incomplete</H>
        <p className="text-sm text-muted">Your account has no role yet. Sign out and register again as a candidate or recruiter.</p>
      </Card>
    );
  }
  if (!s.loading && !s.userId) {
    return (
      <Card className="mx-auto max-w-xl space-y-3">
        <H>Hiring portal</H>
        <p className="text-sm text-muted">Candidates find roles and get referred. Recruiters post roles, nominate candidates and manage onboarding.</p>
        <div className="flex gap-3 text-sm">
          <Link href="/login?next=/portal" className="underline">Sign in</Link>
          <Link href="/portal/register" className="underline">Create an account</Link>
        </div>
      </Card>
    );
  }
  return <p className="p-6 text-sm text-muted">Loading…</p>;
}
