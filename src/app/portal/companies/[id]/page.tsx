"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui";
import { EmptyState, ErrorAlert, useAsync } from "@/components/portal/hr/shared";
import { VerificationBadge } from "@/components/marketplace/projects/StatusBadges";
import { getCompanyServiceProfile, getCompanyProjectStats } from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";

export default function PublicCompanyPage() {
  const { id } = useParams<{ id: string }>();
  const company = useAsync(() => getCompanyPublic(id), [id]);
  const services = useAsync(() => getCompanyServiceProfile(id), [id]);
  const stats = useAsync(() => getCompanyProjectStats(id), [id]);

  if (company.loading) return <p className="text-sm text-muted">Loading company…</p>;
  if (!company.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={company.error} />
        <Card className="text-sm">This company is not available. Only verified companies have public profiles.</Card>
        <Link href="/portal" className="text-sm underline">Back to the portal</Link>
      </div>
    );
  }
  const c = company.data;
  const verified = c.verification === "verified";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">{c.name}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <VerificationBadge status={c.verification} />
          {c.location && <span>{c.location}</span>}
          {c.industry && <span>{c.industry}</span>}
          {c.website && <a className="underline" href={c.website} target="_blank" rel="noopener noreferrer">Website</a>}
        </div>
      </div>

      {!verified && (
        <Card className="text-sm">This company is not yet verified, so its full profile is not shown.</Card>
      )}

      {verified && (
        <>
          <section aria-labelledby="about" className="rounded-2xl border border-line bg-panel p-4 space-y-2">
            <h2 id="about" className="text-sm font-semibold">About</h2>
            <p className="whitespace-pre-line text-sm">{c.about || "No description yet."}</p>
          </section>

          <section aria-label="Track record" className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-line bg-panel p-4"><div className="text-xs text-muted">Completed projects</div><div className="text-xl font-semibold tabular-nums">{stats.data?.completed_projects ?? 0}</div></div>
            <div className="rounded-2xl border border-line bg-panel p-4"><div className="text-xs text-muted">Average rating</div><div className="text-xl font-semibold tabular-nums">{stats.data?.avg_rating != null ? `${Number(stats.data.avg_rating).toFixed(1)} / 5` : "None yet"}</div></div>
            <div className="rounded-2xl border border-line bg-panel p-4"><div className="text-xs text-muted">Reviews</div><div className="text-xl font-semibold tabular-nums">{stats.data?.review_count ?? 0}</div></div>
          </section>

          {services.data ? (
            <section aria-labelledby="svc" className="rounded-2xl border border-line bg-panel p-4 space-y-3 text-sm">
              <h2 id="svc" className="text-sm font-semibold">Services and expertise</h2>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Years in business</dt><dd>{services.data.years_in_business ?? "Not stated"}</dd></div>
                <div><dt className="text-xs text-muted">Team size</dt><dd>{services.data.team_size ?? "Not stated"}</dd></div>
                <div><dt className="text-xs text-muted">Availability</dt><dd className="capitalize">{services.data.availability}</dd></div>
                <div><dt className="text-xs text-muted">Contact</dt><dd>{services.data.contact_name ? `${services.data.contact_name}${services.data.contact_role ? `, ${services.data.contact_role}` : ""}` : "Not stated"}</dd></div>
              </dl>
              <div><dt className="text-xs text-muted">Services</dt><dd>{services.data.services.join(", ") || "Not stated"}</dd></div>
              <div><dt className="text-xs text-muted">Technologies</dt><dd>{services.data.technologies.join(", ") || "Not stated"}</dd></div>
              <div><dt className="text-xs text-muted">Certifications</dt><dd>{services.data.certifications.join(", ") || "Not stated"}</dd></div>
            </section>
          ) : null}

          <section aria-labelledby="portfolio" className="rounded-2xl border border-line bg-panel p-4 space-y-3">
            <h2 id="portfolio" className="text-sm font-semibold">Portfolio and case studies</h2>
            {(services.data?.portfolio ?? []).length === 0 && (services.data?.case_studies ?? []).length === 0 && <EmptyState>No portfolio entries published yet.</EmptyState>}
            <ul className="space-y-2 text-sm">
              {(services.data?.portfolio ?? []).map((p, i) => (
                <li key={`p${i}`} className="rounded-lg border border-line px-3 py-2">
                  <div className="font-medium">{p.title}</div>
                  <p className="text-muted">{p.summary}</p>
                  {p.url && <a className="text-xs underline" href={p.url} target="_blank" rel="noopener noreferrer">View</a>}
                </li>
              ))}
              {(services.data?.case_studies ?? []).map((cs, i) => (
                <li key={`c${i}`} className="rounded-lg border border-line px-3 py-2">
                  <div className="font-medium">Case study: {cs.title}</div>
                  <p className="text-muted">{cs.summary}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
