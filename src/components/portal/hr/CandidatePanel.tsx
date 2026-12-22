"use client";
import type { PipelineRow } from "@/lib/hiring/api";
import { STAGE_LABEL } from "@/lib/hiring/domain";
import { Badge, sectionCls } from "./shared";
import { InterviewPanel } from "./InterviewPanel";
import { SubmissionTimeline } from "./SubmissionTimeline";

const linkCls = "text-xs font-medium text-accent underline underline-offset-2";

/** Side panel for one submission. Parent renders it with `key={row.id}` so inner state resets per candidate. */
export function CandidatePanel({ row, userId, referrerName }: { row: PipelineRow; userId: string | null; referrerName: string | null }) {
  const c = row.candidate;
  const name = row.candidate_name || "Unnamed candidate";

  return (
    <aside aria-label={`Candidate: ${name}`} className="space-y-4">
      <section className={sectionCls}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{name}</h2>
            <p className="text-xs text-muted">{c?.headline || "No headline"}</p>
          </div>
          <Badge tone="accent">{STAGE_LABEL[row.stage]}</Badge>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-muted">Source</dt>
            <dd className="font-medium">
              {row.source === "nominated" ? `Nominated${referrerName ? ` by ${referrerName}` : ""}` : "Applied"}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Match</dt>
            <dd className="font-medium">{row.match_score != null ? `${row.match_score}%` : "Not scored"}</dd>
          </div>
          <div>
            <dt className="text-muted">Experience</dt>
            <dd className="font-medium">{c?.years_experience != null ? `${c.years_experience} yrs` : "Not shared"}</dd>
          </div>
          <div>
            <dt className="text-muted">Location</dt>
            <dd className="font-medium">{c?.location || "Not shared"}</dd>
          </div>
        </dl>

        {c?.skills && c.skills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {c.skills.map((s) => (
              <span key={s} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] text-muted">{s}</span>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-3">
          {c?.contact_email && <a href={`mailto:${c.contact_email}`} className={linkCls}>Email</a>}
          {c?.resume_url && <a href={c.resume_url} target="_blank" rel="noopener noreferrer" className={linkCls}>Resume</a>}
          {c?.linkedin_url && <a href={c.linkedin_url} target="_blank" rel="noopener noreferrer" className={linkCls}>LinkedIn</a>}
          {!c && <p className="text-xs text-muted">Profile details are not available to you.</p>}
        </div>

        {row.note && (
          <div className="mt-3 rounded-lg bg-panel2 p-3 text-xs">
            <div className="mb-1 font-medium text-muted">{row.source === "nominated" ? "Nomination note" : "Application note"}</div>
            <p className="whitespace-pre-line">{row.note}</p>
          </div>
        )}
      </section>

      <section className={sectionCls} aria-labelledby="timeline-heading">
        <h3 id="timeline-heading" className="mb-3 text-sm font-semibold">Timeline</h3>
        <p className="mb-3 text-[11px] text-muted">Notes here are internal. Candidates see stage changes only.</p>
        <SubmissionTimeline submissionId={row.id} userId={userId} />
      </section>

      <section className={sectionCls} aria-labelledby="interviews-heading">
        <h3 id="interviews-heading" className="mb-3 text-sm font-semibold">Interviews</h3>
        <InterviewPanel submissionId={row.id} userId={userId} />
      </section>
    </aside>
  );
}
