"use client";
import { RoleGate } from "@/components/portal/PortalShell";
import { CompanyForm } from "@/components/portal/hr/CompanyForm";
import { CompanyTeam } from "@/components/portal/hr/CompanyTeam";
import { CompanyVerification } from "@/components/portal/hr/CompanyVerification";
import { ErrorAlert, EmptyState, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { getCompany } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";

export default function CompanyPage() {
  return (
    <RoleGate allow={["hr"]}>
      <CompanyInner />
    </RoleGate>
  );
}

function CompanyInner() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const isOwner = s.membership?.role === "owner";

  const company = useAsync(() => (companyId ? getCompany(companyId) : Promise.resolve(null)), [companyId]);

  if (!companyId) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Company</h1>
        <p className="text-sm text-muted">
          {isOwner ? "You are an owner. You can edit the company details." : "You are a recruiter. Only owners can edit the company details."}
        </p>
      </div>

      <ErrorAlert message={company.error} />
      {company.loading && <p className="text-sm text-muted">Loading…</p>}

      {company.data === null && !company.loading && !company.error && <EmptyState>Company not found.</EmptyState>}

      {company.data && (
        <>
          <section className={sectionCls} aria-labelledby="verification-heading">
            <h2 id="verification-heading" className="mb-3 text-sm font-semibold">Verification</h2>
            <CompanyVerification status={company.data.verification} />
          </section>

          <section className={sectionCls} aria-labelledby="details-heading">
            <h2 id="details-heading" className="mb-4 text-sm font-semibold">Company details</h2>
            {isOwner ? (
              <CompanyForm company={company.data} onSaved={company.reload} />
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Company name" value={company.data.name} />
                <Detail label="Website" value={company.data.website} />
                <Detail label="Industry" value={company.data.industry} />
                <Detail label="Location" value={company.data.location} />
                <div className="sm:col-span-2">
                  <Detail label="About" value={company.data.about} />
                </div>
              </dl>
            )}
          </section>

          <CompanyTeam companyId={companyId} userId={s.userId} />
        </>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-sm">{value || "Not set"}</dd>
    </div>
  );
}
