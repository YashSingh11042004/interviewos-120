"use client";
import Link from "next/link";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { RequirementForm } from "@/components/marketplace/RequirementForm";
import { Badge, EmptyState, ErrorAlert, fmtDate, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H } from "@/components/ui";
import { getCompany } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import { listCompanyRequirements, saveRequirement } from "@/lib/marketplace/api";
import { bonusSummary } from "@/lib/marketplace/format";
import type { RequirementInput } from "@/lib/marketplace/schemas";

const STATUS_TONE: Record<string, "good" | "warn" | "bad" | "accent" | "muted"> = {
  draft: "muted", published: "good", paused: "warn", closed: "bad", filled: "accent",
};

export default function CompanyRequirementsPage() {
  return (
    <RoleGate allow={["hr"]}>
      <RequirementsInner />
    </RoleGate>
  );
}

function RequirementsInner() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const company = useAsync(async () => (companyId ? getCompany(companyId) : null), [companyId]);
  const list = useAsync(async () => (companyId ? listCompanyRequirements(companyId) : []), [companyId]);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!companyId) return null;
  const verified = company.data?.verification === "verified";

  const create = async (data: RequirementInput) => {
    if (!s.userId) return;
    const id = await saveRequirement(companyId, s.userId, data);
    setCreating(false);
    setNotice("Requirement saved as a draft. Open it to publish to verified recruiters.");
    list.reload();
    return id;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Hiring requirements</h1>
          <p className="text-sm text-muted">Publish a requirement to verified freelance recruiters. Each submitted candidate is tracked with its bonus terms.</p>
        </div>
        <Btn variant="primary" onClick={() => { setCreating((v) => !v); setNotice(null); }} aria-expanded={creating}>{creating ? "Close form" : "New requirement"}</Btn>
      </div>
      {company.data && !verified && (
        <Card><p className="text-sm text-warn">Your company is {company.data.verification}. You can prepare requirements, but they cannot be published until the platform verifies the company.</p></Card>
      )}
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      <ErrorAlert message={list.error ?? company.error} />
      {creating && <RequirementForm submitLabel="Save as draft" onSubmit={async (d) => { await create(d); }} />}

      {list.loading ? <p className="text-sm text-muted">Loading requirements…</p> : (list.data ?? []).length === 0 ? (
        <EmptyState>No requirements yet. Create one to open your hiring to freelance recruiters.</EmptyState>
      ) : (
        <ul className="grid gap-3" aria-label="Requirements">
          {(list.data ?? []).map((r) => (
            <li key={r.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <Link href={`/portal/hr/requirements/${r.id}`} className="font-semibold underline-offset-4 hover:underline">{r.title}</Link>
                  <p className="text-sm text-muted">{r.vacancies} vacancy(ies) · {r.work_mode} · Deadline {fmtDate(r.deadline)} · Bonus {bonusSummary(r)}</p>
                </div>
                <Badge tone={STATUS_TONE[r.status] ?? "muted"}>{r.status}</Badge>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {!companyId && <H>No company linked</H>}
    </div>
  );
}
