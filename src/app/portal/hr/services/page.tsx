"use client";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn } from "@/components/ui";
import { ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { getCompanyServiceProfile, saveCompanyServiceProfile, uploadCompanyLogo, type CompanyServiceProfile } from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";
import { usePortalSession } from "@/lib/hiring/session";

interface PortfolioItem { title: string; url: string; summary: string }
interface CaseStudy { title: string; summary: string }

const list = (s: string) => Array.from(new Set(s.split(",").map((x) => x.trim()).filter(Boolean))).slice(0, 40);
const MAX_LOGO = 2 * 1024 * 1024;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

export default function CompanyServicesPage() {
  return (
    <RoleGate allow={["hr"]}>
      <Services />
    </RoleGate>
  );
}

function Services() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const profile = useAsync(() => (companyId ? getCompanyServiceProfile(companyId) : Promise.resolve(null)), [companyId]);
  if (profile.loading) return <p className="text-sm text-muted">Loading company profile…</p>;
  return <ServicesForm key={profile.data?.company_id ?? "new"} companyId={companyId} initial={profile.data} onSaved={profile.reload} />;
}

function ServicesForm({ companyId, initial, onSaved }: { companyId: string | null; initial: CompanyServiceProfile | null; onSaved: () => void }) {
  const profile = { reload: onSaved };
  const company = useAsync(() => (companyId ? getCompanyPublic(companyId) : Promise.resolve(null)), [companyId]);
  const [years, setYears] = useState(() => (initial?.years_in_business == null ? "" : String(initial.years_in_business)));
  const [team, setTeam] = useState(() => (initial?.team_size == null ? "" : String(initial.team_size)));
  const [services, setServices] = useState(() => (initial?.services ?? []).join(", "));
  const [tech, setTech] = useState(() => (initial?.technologies ?? []).join(", "));
  const [certs, setCerts] = useState(() => (initial?.certifications ?? []).join(", "));
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(() => (initial?.portfolio ?? []).map((x) => ({ title: x.title, url: x.url ?? "", summary: x.summary })));
  const [cases, setCases] = useState<CaseStudy[]>(() => initial?.case_studies ?? []);
  const [availability, setAvailability] = useState<"available" | "limited" | "unavailable">(() => initial?.availability ?? "available");
  const [contactName, setContactName] = useState(() => initial?.contact_name ?? "");
  const [contactRole, setContactRole] = useState(() => initial?.contact_role ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const save = async () => {
    if (!companyId) return;
    setError(null);
    setNotice(null);
    const y = years === "" ? null : Number(years);
    const t = team === "" ? null : Number(team);
    if (y != null && (!Number.isInteger(y) || y < 0 || y > 300)) return setError("Years in business must be a whole number from 0 to 300.");
    if (t != null && (!Number.isInteger(t) || t < 1)) return setError("Team size must be a whole number of at least 1.");
    for (const item of portfolio) {
      if (item.url && !/^https?:\/\/\S+$/i.test(item.url)) return setError("Portfolio links must start with http:// or https://");
    }
    setBusy(true);
    try {
      await saveCompanyServiceProfile(companyId, {
        years_in_business: y,
        team_size: t,
        services: list(services),
        technologies: list(tech),
        certifications: list(certs),
        portfolio: portfolio.filter((x) => x.title.trim()).map((x) => ({ title: x.title.trim(), url: x.url.trim() || null, summary: x.summary.trim() })),
        case_studies: cases.filter((x) => x.title.trim()).map((x) => ({ title: x.title.trim(), summary: x.summary.trim() })),
        availability,
        contact_name: contactName.trim() || null,
        contact_role: contactRole.trim() || null,
      });
      setNotice("Company profile saved.");
      profile.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onLogo = async (file: File | null) => {
    if (!file || !companyId) return;
    setLogoError(null);
    if (file.size > MAX_LOGO) return setLogoError("Logo must be 2 MB or smaller.");
    if (!LOGO_TYPES.includes(file.type)) return setLogoError("Use a PNG, JPG or WebP image.");
    try {
      await uploadCompanyLogo(companyId, file);
      setNotice("Logo updated.");
      profile.reload();
    } catch (e) {
      setLogoError(errorMessage(e));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Services and portfolio</h1>
        <p className="text-sm text-muted">Clients see this profile on your company page and when they compare proposals. {company.data?.verification === "verified" ? "Your company is verified." : "Verification is needed before clients can award you projects."}</p>
      </div>

      <section className={sectionCls} aria-labelledby="svc-basics">
        <h2 id="svc-basics" className="mb-4 text-sm font-semibold">Company</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sv-years" label="Years in business" type="number" min={0} max={300} value={years} onChange={(e) => setYears(e.target.value)} />
          <TextField id="sv-team" label="Team size" type="number" min={1} value={team} onChange={(e) => setTeam(e.target.value)} />
          <SelectField id="sv-avail" label="Availability" value={availability} onChange={(e) => setAvailability(e.target.value as typeof availability)}>
            <option value="available">Available for new projects</option>
            <option value="limited">Limited capacity</option>
            <option value="unavailable">Not taking new projects</option>
          </SelectField>
          <TextField id="sv-cert" label="Certifications (comma separated)" value={certs} onChange={(e) => setCerts(e.target.value)} />
          <div className="sm:col-span-2">
            <TextField id="sv-services" label="Services offered (comma separated)" value={services} onChange={(e) => setServices(e.target.value)} hint="Example: product engineering, data platforms, DevOps" />
          </div>
          <div className="sm:col-span-2">
            <TextField id="sv-tech" label="Technology expertise (comma separated)" value={tech} onChange={(e) => setTech(e.target.value)} />
          </div>
        </div>
      </section>

      <section className={sectionCls} aria-labelledby="svc-logo">
        <h2 id="svc-logo" className="mb-3 text-sm font-semibold">Logo</h2>
        <p className="mb-2 text-xs text-muted">PNG, JPG or WebP, 2 MB maximum.</p>
        <input type="file" accept="image/png,image/jpeg,image/webp" className="text-sm" onChange={(e) => onLogo(e.target.files?.[0] ?? null)} aria-describedby="logo-help" />
        <p id="logo-help" className="sr-only">Choose an image to replace the company logo.</p>
        <ErrorAlert message={logoError} />
      </section>

      <section className={sectionCls} aria-labelledby="svc-portfolio">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="svc-portfolio" className="text-sm font-semibold">Portfolio</h2>
          <Btn onClick={() => setPortfolio((p) => [...p, { title: "", url: "", summary: "" }])} disabled={portfolio.length >= 20}>Add entry</Btn>
        </div>
        {portfolio.length === 0 && <p className="text-sm text-muted">No portfolio entries yet.</p>}
        <div className="space-y-3">
          {portfolio.map((item, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-2">
              <TextField id={`pf-t-${i}`} label="Project name" maxLength={120} value={item.title} onChange={(e) => setPortfolio((p) => p.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <TextField id={`pf-u-${i}`} label="Link (optional)" type="url" maxLength={300} value={item.url} onChange={(e) => setPortfolio((p) => p.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
              <div className="sm:col-span-2"><TextAreaField id={`pf-s-${i}`} label="Summary" rows={2} maxLength={1000} value={item.summary} onChange={(e) => setPortfolio((p) => p.map((x, j) => (j === i ? { ...x, summary: e.target.value } : x)))} /></div>
              <div><Btn variant="ghost" onClick={() => setPortfolio((p) => p.filter((_, j) => j !== i))}>Remove entry</Btn></div>
            </div>
          ))}
        </div>
      </section>

      <section className={sectionCls} aria-labelledby="svc-cases">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="svc-cases" className="text-sm font-semibold">Case studies</h2>
          <Btn onClick={() => setCases((c) => [...c, { title: "", summary: "" }])} disabled={cases.length >= 20}>Add case study</Btn>
        </div>
        {cases.length === 0 && <p className="text-sm text-muted">No case studies yet.</p>}
        <div className="space-y-3">
          {cases.map((item, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-line p-3">
              <TextField id={`cs-t-${i}`} label="Title" maxLength={120} value={item.title} onChange={(e) => setCases((c) => c.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <TextAreaField id={`cs-s-${i}`} label="What was delivered and the outcome" rows={3} maxLength={2000} value={item.summary} onChange={(e) => setCases((c) => c.map((x, j) => (j === i ? { ...x, summary: e.target.value } : x)))} />
              <Btn variant="ghost" onClick={() => setCases((c) => c.filter((_, j) => j !== i))}>Remove case study</Btn>
            </div>
          ))}
        </div>
      </section>

      <section className={sectionCls} aria-labelledby="svc-contact">
        <h2 id="svc-contact" className="mb-4 text-sm font-semibold">Contact representative</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sv-cname" label="Name" maxLength={120} value={contactName} onChange={(e) => setContactName(e.target.value)} />
          <TextField id="sv-crole" label="Role" maxLength={120} value={contactRole} onChange={(e) => setContactRole(e.target.value)} />
        </div>
      </section>

      <ErrorAlert message={error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      <div className="flex justify-end">
        <Btn variant="primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save profile"}</Btn>
      </div>
    </div>
  );
}
