"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { usePortalSession } from "@/lib/hiring/session";
import { Badge, EmptyState, ErrorAlert, errorMessage, fmtDateTime, Field, sectionCls, SelectField, TextAreaField, useAsync, type BadgeTone } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { CandidateForm, valuesFrom } from "@/components/vault/CandidateForm";
import {
  findVaultDuplicates, getVaultCandidate, getVaultCompensation, listCompanyOpenJobs, listResumeVersions, listVaultEvents,
  mergeVaultCandidates, setVaultConsent, signedResumeUrl, uploadResumeVersion, type VaultCandidate, type DuplicateMatch,
} from "@/lib/vault/api";
import { AVAILABILITY_LABEL, explainMatch, normalizeEmail, normalizePhoneDigits, sha256Hex, validateResumeFile } from "@/lib/vault/domain";

export default function VaultCandidatePage() {
  return (
    <RoleGate allow={["hr"]}>
      <Inner />
    </RoleGate>
  );
}

const CONSENT_TONE: Record<string, BadgeTone> = { granted: "good", withdrawn: "bad", not_recorded: "warn" };

function Inner() {
  const { id } = useParams<{ id: string }>();
  const session = usePortalSession();
  const companyId = session.membership?.company_id ?? null;
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const data = useAsync(async () => {
    const candidate = await getVaultCandidate(id);
    if (!candidate) return null;
    const [comp, resumes, events, jobs, dups] = await Promise.all([
      getVaultCompensation(id),
      listResumeVersions(id),
      listVaultEvents(id),
      companyId ? listCompanyOpenJobs(companyId) : Promise.resolve([]),
      findVaultDuplicates(candidate.email, candidate.phone_digits),
    ]);
    return { candidate, comp, resumes, events, jobs, dups: dups.filter((d) => d.candidate_id !== id) };
  }, [id, companyId]);

  const c = data.data?.candidate ?? null;
  const canComp = !!c && (c.assigned_recruiter_id === session.userId || session.membership?.role === "owner");

  const flash = (msg: string) => { setNotice(msg); setError(null); };
  const fail = (e: unknown) => { setError(errorMessage(e)); setNotice(null); };

  if (data.loading) return <p className="text-sm text-muted">Loading candidate…</p>;
  if (!data.data && !data.error) return <EmptyState>Candidate not found.</EmptyState>;
  if (data.error) return <ErrorAlert message={data.error} />;
  if (!c || !data.data) return <EmptyState>Candidate not found.</EmptyState>;

  if (c.status === "merged") {
    return (
      <div className="space-y-3">
        <Link href="/portal/hr/vault" className="text-xs text-muted hover:text-fg">← Resume Vault</Link>
        <EmptyState>This record was merged into another candidate.{" "}
          <Link className="underline" href={`/portal/hr/vault/${c.merged_into_id}`}>Open the kept record</Link>.</EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/portal/hr/vault" className="text-xs text-muted hover:text-fg">← Resume Vault</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{c.full_name}</h1>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge tone={CONSENT_TONE[c.consent_status] ?? "muted"}>Consent: {c.consent_status.replace("_", " ")}</Badge>
            <Badge tone="muted">Complete {c.profile_completeness}%</Badge>
          </div>
        </div>
        <p className="text-sm text-muted">{[c.current_title, c.current_company, c.current_city].filter(Boolean).join(" · ") || "No career details recorded yet"}</p>
      </div>

      <ErrorAlert message={error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}

      {editing ? (
        <section aria-labelledby="edit-head" className="space-y-3">
          <h2 id="edit-head" className="text-sm font-semibold">Edit profile</h2>
          <CandidateForm
            candidateId={c.id}
            initial={valuesFrom(c, canComp ? data.data.comp : null)}
            showComp={canComp}
            onSaved={() => { setEditing(false); flash("Profile saved."); data.reload(); }}
            onCancel={() => setEditing(false)}
          />
        </section>
      ) : (
        <Profile c={c} comp={canComp ? data.data.comp : null} canComp={canComp} onEdit={() => setEditing(true)} />
      )}

      <Resumes companyId={companyId} c={c} resumes={data.data.resumes} onDone={(m) => { flash(m); data.reload(); }} onError={fail} />
      <Consent c={c} onDone={(m) => { flash(m); data.reload(); }} onError={fail} />
      <Duplicates c={c} dups={data.data.dups} onDone={(m) => { flash(m); data.reload(); }} onError={fail} />
      <Match c={c} jobs={data.data.jobs} />

      <section className={`${sectionCls} space-y-3`} aria-labelledby="tl-head">
        <h2 id="tl-head" className="text-sm font-semibold">Timeline</h2>
        {data.data.events.length === 0 ? <p className="text-sm text-muted">No events yet.</p> : (
          <ol className="space-y-2 text-sm">
            {data.data.events.map((e) => (
              <li key={e.id} className="border-l-2 border-line pl-3">
                <span className="font-medium">{e.kind.replace(/_/g, " ")}</span>
                {e.body && <span className="text-muted"> · {e.body}</span>}
                <div className="text-xs text-muted">{fmtDateTime(e.created_at)}</div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Profile({ c, comp, canComp, onEdit }: { c: VaultCandidate; comp: { current_ctc_lpa: number | null; expected_ctc_lpa: number | null } | null; canComp: boolean; onEdit: () => void }) {
  const rows: [string, string | null | undefined][] = [
    ["Email", c.email], ["Phone", c.phone_digits], ["City", c.current_city],
    ["Preferred locations", c.preferred_locations.join(", ")], ["Experience (years)", c.total_experience_years?.toString()],
    ["Relevant experience (years)", c.relevant_experience_years?.toString()], ["Education", c.education],
    ["Certifications", c.certifications.join(", ")], ["Skills", c.skills.join(", ")],
    ["Availability", AVAILABILITY_LABEL[c.availability]], ["Notice period (days)", c.notice_period_days?.toString()],
    ["LinkedIn", c.linkedin_url], ["GitHub", c.github_url], ["Portfolio", c.portfolio_url],
    ["Source", c.source], ["Tags", c.tags.join(", ")],
  ];
  return (
    <section className={`${sectionCls} space-y-4`} aria-labelledby="profile-head">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="profile-head" className="text-sm font-semibold">Profile</h2>
        <Btn onClick={onEdit}>Edit profile</Btn>
      </div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="break-words">{v || <span className="text-muted">Not recorded</span>}</dd>
          </div>
        ))}
        {canComp && (
          <div className="sm:col-span-2 rounded-xl border border-line p-3">
            <dt className="text-xs text-muted">Compensation (restricted to owner and assigned recruiter)</dt>
            <dd>Current CTC: {comp?.current_ctc_lpa != null ? `${comp.current_ctc_lpa} LPA` : "Not recorded"} · Expected CTC: {comp?.expected_ctc_lpa != null ? `${comp.expected_ctc_lpa} LPA` : "Not recorded"}</dd>
          </div>
        )}
      </dl>
      {c.internal_notes && <p className="whitespace-pre-line rounded-xl bg-panel2 p-3 text-sm">{c.internal_notes}</p>}
    </section>
  );
}

function Resumes({ companyId, c, resumes, onDone, onError }: {
  companyId: string | null; c: VaultCandidate; resumes: Awaited<ReturnType<typeof listResumeVersions>>;
  onDone: (m: string) => void; onError: (e: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file || !companyId) return;
    const problem = validateResumeFile(file);
    if (problem) { setLocalError(problem); return; }
    setLocalError(null);
    setBusy(true);
    try {
      const hash = await sha256Hex(file);
      const version = await uploadResumeVersion(companyId, c.id, file, hash);
      onDone(`Resume saved as version ${version}.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const open = async (path: string) => {
    try {
      const url = await signedResumeUrl(path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      onError(e);
    }
  };

  return (
    <section className={`${sectionCls} space-y-4`} aria-labelledby="res-head">
      <h2 id="res-head" className="text-sm font-semibold">Resumes</h2>
      <p className="text-xs text-muted">Files are private. Each opens through a short-lived link for members of your company only.</p>
      <ErrorAlert message={localError} />
      {resumes.length === 0 ? <p className="text-sm text-muted">No resume yet.</p> : (
        <ul className="space-y-2 text-sm">
          {resumes.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
              <div>
                <span className="font-medium">v{r.version}{r.is_latest ? " (latest)" : ""}</span> · {r.file_name}
                <div className="text-xs text-muted">{(r.size_bytes / 1024).toFixed(0)} KB · {fmtDateTime(r.created_at)}</div>
              </div>
              <Btn onClick={() => void open(r.storage_path)}>Open</Btn>
            </li>
          ))}
        </ul>
      )}
      <label className="block text-sm">
        <span className="font-medium">Add a resume version</span>
        <span className="block text-xs text-muted">PDF or DOCX, up to 10 MB. Identical files are refused.</span>
        <input type="file" accept=".pdf,.docx,application/pdf" disabled={busy || !companyId}
          className="mt-2 block text-sm" onChange={(e) => void upload(e.target.files?.[0])} />
      </label>
      {busy && <p className="text-sm text-muted" role="status">Uploading…</p>}
    </section>
  );
}

function Consent({ c, onDone, onError }: { c: VaultCandidate; onDone: (m: string) => void; onError: (e: unknown) => void }) {
  const [basis, setBasis] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (status: "granted" | "withdrawn") => {
    setBusy(true);
    try {
      await setVaultConsent(c.id, status, basis.trim());
      setBasis("");
      onDone(status === "granted" ? "Consent recorded." : "Consent withdrawn.");
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`${sectionCls} space-y-3`} aria-labelledby="cons-head">
      <h2 id="cons-head" className="text-sm font-semibold">Consent</h2>
      <p className="text-sm">
        Status: <Badge tone={CONSENT_TONE[c.consent_status] ?? "muted"}>{c.consent_status.replace("_", " ")}</Badge>
        {c.consent_recorded_at && <span className="text-muted"> · recorded {fmtDateTime(c.consent_recorded_at)}</span>}
      </p>
      {c.consent_basis && <p className="text-sm text-muted">How it was obtained: {c.consent_basis}</p>}
      <Field id="cons-basis" label="How was consent obtained?" hint="For example: email from candidate, 12 Dec 2026. Required (3 characters or more).">
        <input id="cons-basis" className="mt-1 block w-full rounded-lg border border-line bg-panel p-2 text-sm" value={basis} onChange={(e) => setBasis(e.target.value)} maxLength={200} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" disabled={busy || basis.trim().length < 3 || c.consent_status === "granted"} onClick={() => void act("granted")}>Record consent</Btn>
        <Btn disabled={busy || basis.trim().length < 3 || c.consent_status !== "granted"} onClick={() => {
          if (window.confirm("Withdraw consent? The candidate will no longer be shown as consenting.")) void act("withdrawn");
        }}>Withdraw consent</Btn>
      </div>
    </section>
  );
}

function Duplicates({ c, dups, onDone, onError }: { c: VaultCandidate; dups: DuplicateMatch[]; onDone: (m: string) => void; onError: (e: unknown) => void }) {
  const [target, setTarget] = useState<string>("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = useMemo(() => dups.find((d) => d.candidate_id === target) ?? null, [dups, target]);
  const merge = async () => {
    if (!selected) return;
    if (!window.confirm(`Merge ${selected.full_name} into ${c.full_name}? Their resumes move here. Nothing is deleted, and the merge is recorded in the audit log.`)) return;
    setBusy(true);
    try {
      await mergeVaultCandidates(c.id, selected.candidate_id, reason.trim());
      setTarget(""); setReason("");
      onDone(`Merged ${selected.full_name} into this record.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`${sectionCls} space-y-3`} aria-labelledby="dup-head">
      <h2 id="dup-head" className="text-sm font-semibold">Duplicates</h2>
      {dups.length === 0 ? <p className="text-sm text-muted">No other active record shares this email or phone.</p> : (
        <>
          <ul className="space-y-1 text-sm">
            {dups.map((d) => (
              <li key={d.candidate_id}>
                <Link className="underline" href={`/portal/hr/vault/${d.candidate_id}`}>{d.full_name}</Link> · matched on {d.matched_on}
              </li>
            ))}
          </ul>
          <SelectField id="merge-target" label="Merge which record into this one?" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choose a record</option>
            {dups.map((d) => <option key={d.candidate_id} value={d.candidate_id}>{d.full_name}</option>)}
          </SelectField>
          <TextAreaField id="merge-reason" label="Reason for the merge" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} hint="At least 10 characters. Recorded in the audit log." />
          <Btn disabled={busy || !selected || reason.trim().length < 10} onClick={() => void merge()}>Merge records</Btn>
        </>
      )}
      <p className="text-xs text-muted">Normalized email: {normalizeEmail(c.email ?? "") ?? "none"} · phone digits: {normalizePhoneDigits(c.phone_digits ?? "") ?? "none"}</p>
    </section>
  );
}

function Match({ c, jobs }: { c: VaultCandidate; jobs: Awaited<ReturnType<typeof listCompanyOpenJobs>> }) {
  const [jobId, setJobId] = useState("");
  const job = jobs.find((j) => j.id === jobId) ?? null;
  const result = job
    ? explainMatch(
        { skills: c.skills, total_experience_years: c.total_experience_years, current_city: c.current_city, preferred_locations: c.preferred_locations, availability: c.availability },
        { skills: job.skills, min_years: job.min_years, max_years: job.max_years, location: job.location },
      )
    : null;
  return (
    <section className={`${sectionCls} space-y-3`} aria-labelledby="match-head">
      <h2 id="match-head" className="text-sm font-semibold">Match against a job</h2>
      {jobs.length === 0 ? <p className="text-sm text-muted">No open, draft or paused jobs yet. Create a job to compare.</p> : (
        <SelectField id="match-job" label="Job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">Choose a job</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} ({j.status})</option>)}
        </SelectField>
      )}
      {result && (
        <div className="space-y-2 text-sm">
          <p>Required skills matched: <strong>{result.skillCoverage ?? "n/a"}{result.skillCoverage != null ? "%" : ""}</strong> ({result.matchedSkills.length} of {result.requiredSkills})</p>
          <p>Matched: {result.matchedSkills.join(", ") || "none"}</p>
          <p>Missing: {result.missingSkills.join(", ") || "none"}</p>
          <p>Experience: {result.experience === "unknown" ? "not recorded" : result.experience}</p>
          <p>Location: {result.location}</p>
          <p>Availability: {result.availabilityNote}</p>
          <p className="text-xs text-muted">{result.caveat}</p>
        </div>
      )}
    </section>
  );
}
