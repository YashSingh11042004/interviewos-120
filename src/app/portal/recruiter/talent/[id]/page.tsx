"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidateForm, candidateToValues } from "@/components/marketplace/CandidateForm";
import { Badge, ErrorAlert, errorMessage, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H } from "@/components/ui";
import { usePortalSession } from "@/lib/hiring/session";
import {
  getRecruiterCandidate, requestCandidateConsent, saveRecruiterCandidate, signedFileUrl, uploadCandidateResume,
} from "@/lib/marketplace/api";
import type { RecruiterCandidateInput } from "@/lib/marketplace/schemas";

const MAX_RESUME = 10 * 1024 * 1024;
const RESUME_TYPES = [
  "application/pdf", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export default function TalentDetailPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <CandidateDetail />
    </RoleGate>
  );
}

function CandidateDetail() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const c = useAsync(async () => getRecruiterCandidate(id), [id]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (c.loading) return <p className="text-sm text-muted">Loading candidate…</p>;
  if (c.error) return <ErrorAlert message={c.error} />;
  if (!c.data || c.data.recruiter_id !== s.userId) {
    return (
      <Card className="space-y-2">
        <H>Candidate not found</H>
        <Link href="/portal/recruiter/talent" className="text-sm underline">Back to candidates</Link>
      </Card>
    );
  }
  const cand = c.data;

  const save = async (data: RecruiterCandidateInput) => {
    await saveRecruiterCandidate(cand.recruiter_id, data, cand.id);
    setNotice("Candidate saved.");
    c.reload();
  };

  const openResume = async () => {
    setError(null);
    try {
      window.open(await signedFileUrl(cand.resume_path!), "_blank", "noopener");
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/portal/recruiter/talent" className="text-xs text-muted hover:text-fg">← All candidates</Link>
          <h1 className="text-xl font-semibold">{cand.full_name}</h1>
          <p className="text-sm text-muted">Private to you. Contact details and resume are not shown to companies.</p>
        </div>
        <Badge tone={cand.consent_status === "granted" ? "good" : cand.consent_status === "pending" ? "warn" : "muted"}>
          {cand.consent_status}
        </Badge>
      </div>

      <ConsentPanel candidateId={cand.id} status={cand.consent_status} hasEmail={!!cand.email} onChanged={() => c.reload()} />
      <ResumePanel candidateId={cand.id} resumePath={cand.resume_path} onUploaded={() => c.reload()} onOpen={openResume} />

      <ErrorAlert message={error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      <CandidateForm key={cand.updated_at} initial={candidateToValues(cand)} submitLabel="Save changes" onSubmit={save} />
    </div>
  );
}

function ConsentPanel({ candidateId, status, hasEmail, onChanged }: {
  candidateId: string; status: string; hasEmail: boolean; onChanged: () => void;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const request = async () => {
    setError(null);
    setBusy(true);
    try {
      const token = await requestCandidateConsent(candidateId);
      setLink(`${window.location.origin}/consent/${token}`);
      setCopied(false);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };

  const explanation: Record<string, string> = {
    none: "Ask the candidate for consent before you submit them. Consent is recorded when the candidate opens the link and accepts.",
    pending: "A consent link is waiting for the candidate. It expires after 14 days. Requesting again creates a new link and the old one stops working.",
    granted: "The candidate has consented. You can submit them to a requirement. They can withdraw consent with the same link, which closes open submissions.",
    declined: "The candidate declined. You can request consent again, but please respect their answer.",
    withdrawn: "The candidate withdrew consent. Their open submissions were closed. Request consent again only with their agreement.",
  };

  return (
    <section className={sectionCls} aria-labelledby="consent-heading">
      <h2 id="consent-heading" className="mb-2 text-sm font-semibold">Consent</h2>
      <p className="text-sm text-muted">{explanation[status] ?? explanation.none}</p>
      {!hasEmail && <p className="mt-2 text-sm text-warn">Add the candidate&apos;s email in the form below before requesting consent.</p>}
      {status !== "granted" && (
        <div className="mt-3 space-y-3">
          <Btn variant="primary" onClick={() => void request()} disabled={busy || !hasEmail}>
            {busy ? "Creating link…" : "Request consent"}
          </Btn>
          {link && (
            <div className="space-y-2 rounded-lg border border-line bg-panel2 p-3">
              <p className="text-xs text-muted">Share this link with the candidate. It is shown only now; copy it before you leave this page.</p>
              <p className="break-all font-mono text-xs" data-testid="consent-link">{link}</p>
              <Btn onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Btn>
            </div>
          )}
        </div>
      )}
      <div className="mt-2"><ErrorAlert message={error} /></div>
    </section>
  );
}

function ResumePanel({ candidateId, resumePath, onUploaded, onOpen }: {
  candidateId: string; resumePath: string | null; onUploaded: () => void; onOpen: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    setError(null);
    setMessage(null);
    if (!file) return;
    if (!RESUME_TYPES.includes(file.type)) return setError("Upload a PDF, DOC or DOCX file");
    if (file.size > MAX_RESUME) return setError("The resume must be 10 MB or smaller");
    setBusy(true);
    try {
      await uploadCandidateResume(candidateId, file);
      setMessage("Resume uploaded.");
      onUploaded();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={sectionCls} aria-labelledby="resume-heading">
      <h2 id="resume-heading" className="mb-2 text-sm font-semibold">Resume</h2>
      <p className="mb-3 text-xs text-muted">Upload only with the candidate&apos;s permission. PDF, DOC or DOCX, up to 10 MB.</p>
      <div className="flex flex-wrap items-center gap-3">
        {resumePath ? <Btn onClick={onOpen}>Open resume</Btn> : <span className="text-sm text-muted">No resume uploaded.</span>}
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
          <span className="rounded-lg border border-line bg-panel px-3 py-2 font-semibold hover:bg-panel2">{busy ? "Uploading…" : resumePath ? "Replace resume" : "Upload resume"}</span>
          <input type="file" accept=".pdf,.doc,.docx" className="sr-only" disabled={busy} onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Resume file" />
        </label>
      </div>
      <div className="mt-3 space-y-2"><ErrorAlert message={error} />{message && <p role="status" className="text-sm text-good">{message}</p>}</div>
    </section>
  );
}
