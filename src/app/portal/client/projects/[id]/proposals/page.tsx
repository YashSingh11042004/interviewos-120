"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, Card } from "@/components/ui";
import { EmptyState, ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, fmtDateTime, sectionCls, useAsync, zodErrors } from "@/components/portal/hr/shared";
import { ConfirmAction, useAction } from "@/components/marketplace/projects/ConfirmAction";
import { MeetingStatusBadge, ProjectStatusBadge, ProposalStatusBadge, VerificationBadge } from "@/components/marketplace/projects/StatusBadges";
import {
  awardProject, clientReviewProposal, getProject, getProposal, listProjectAwards, listProjectMeetings, listProjectProposals, proposeMeeting,
  respondMeeting, type ComparisonFilters, type ComparisonRow, type ProposalRow,
} from "@/lib/marketplace/api";
import { meetingResponder, meetingActionsFor, type MeetingStatus, type ProjectStatus } from "@/lib/marketplace/domain";
import { meetingSchema } from "@/lib/marketplace/schemas";

const SORTS: [string, string][] = [
  ["submitted_desc", "Newest first"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["timeline_asc", "Shortest timeline"],
  ["rating_desc", "Highest rated"],
  ["company_asc", "Company name"],
];
const PAGE_SIZE = 20;
const MAX_COMPARE = 3;

interface FilterForm {
  status: string;
  min_price: string;
  max_price: string;
  max_timeline_weeks: string;
  min_rating: string;
  verified_only: boolean;
  saved_only: boolean;
  shortlisted_only: boolean;
  experience: string;
}
const NO_FILTERS: FilterForm = {
  status: "", min_price: "", max_price: "", max_timeline_weeks: "", min_rating: "", verified_only: false,
  saved_only: false, shortlisted_only: false, experience: "",
};

function toFilters(f: FilterForm): ComparisonFilters {
  const out: ComparisonFilters = {};
  if (f.status) out.status = f.status;
  if (f.min_price) out.min_price = Number(f.min_price);
  if (f.max_price) out.max_price = Number(f.max_price);
  if (f.max_timeline_weeks) out.max_timeline_weeks = Number(f.max_timeline_weeks);
  if (f.min_rating) out.min_rating = Number(f.min_rating);
  if (f.verified_only) out.verified_only = true;
  if (f.saved_only) out.saved_only = true;
  if (f.shortlisted_only) out.shortlisted_only = true;
  if (f.experience.trim()) out.experience = f.experience.trim();
  return out;
}

export default function ProposalComparisonPage() {
  return (
    <RoleGate allow={["client"]}>
      <Comparison />
    </RoleGate>
  );
}

function Comparison() {
  const { id } = useParams<{ id: string }>();
  const project = useAsync(() => getProject(id), [id]);
  const [form, setForm] = useState<FilterForm>(NO_FILTERS);
  const [applied, setApplied] = useState<FilterForm>(NO_FILTERS);
  const [sort, setSort] = useState("submitted_desc");
  const [page, setPage] = useState(1);
  const [compare, setCompare] = useState<string[]>([]);
  const [openPanel, setOpenPanel] = useState<{ id: string; kind: "clarify" | "revision" | "meeting" } | null>(null);
  const [panelText, setPanelText] = useState("");
  const action = useAction();

  const rows = useAsync(
    () => listProjectProposals(id, toFilters(applied), sort, page, PAGE_SIZE),
    [id, JSON.stringify(applied), sort, page],
  );
  const meetings = useAsync(() => listProjectMeetings(id), [id]);
  const awards = useAsync(() => listProjectAwards(id), [id]);

  const list: ComparisonRow[] = rows.data ?? [];
  const total = list[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasActiveAward = (awards.data ?? []).some((a) => a.status === "offered" || a.status === "accepted");
  const status = project.data?.status as ProjectStatus | undefined;
  const reviewOpen = status === "published" || status === "paused";

  const toggleCompare = (proposalId: string) => {
    setCompare((c) => {
      if (c.includes(proposalId)) return c.filter((x) => x !== proposalId);
      if (c.length >= MAX_COMPARE) {
        action.setError(`Compare up to ${MAX_COMPARE} proposals at a time.`);
        return c;
      }
      return [...c, proposalId];
    });
  };

  const applyFilters = () => {
    setApplied(form);
    setPage(1);
  };

  const run = (fn: () => Promise<unknown>, success: string) => action.run(async () => { await fn(); rows.reload(); meetings.reload(); awards.reload(); }, success);

  const closePanel = () => {
    setOpenPanel(null);
    setPanelText("");
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href={`/portal/client/projects/${id}`} className="text-xs text-muted hover:text-fg">← Project</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">Proposals: {project.data?.title ?? ""}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {status && <ProjectStatusBadge status={status} />}
              <span>{total} proposal{total === 1 ? "" : "s"} received</span>
            </div>
          </div>
        </div>
        <p className="text-sm text-muted">Compare every proposal, shortlist the ones you want to talk to, and award the project when you are ready. Nothing is selected automatically, and the cheapest bid is not preferred.</p>
      </div>

      <ErrorAlert message={project.error ?? rows.error ?? meetings.error} />
      <ErrorAlert message={action.error} />
      {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}

      <form
        className={sectionCls}
        aria-label="Filter proposals"
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField id="f-min" label="Quotation minimum" type="number" min={0} value={form.min_price} onChange={(e) => setForm({ ...form, min_price: e.target.value })} />
          <TextField id="f-max" label="Quotation maximum" type="number" min={0} value={form.max_price} onChange={(e) => setForm({ ...form, max_price: e.target.value })} />
          <TextField id="f-weeks" label="Timeline up to (weeks)" type="number" min={1} max={260} value={form.max_timeline_weeks} onChange={(e) => setForm({ ...form, max_timeline_weeks: e.target.value })} />
          <SelectField id="f-rating" label="Minimum rating" value={form.min_rating} onChange={(e) => setForm({ ...form, min_rating: e.target.value })}>
            <option value="">Any</option>
            {["3", "3.5", "4", "4.5"].map((r) => <option key={r} value={r}>{r} and above</option>)}
          </SelectField>
          <SelectField id="f-status" label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="">All proposals</option>
            <option value="submitted">Submitted</option>
            <option value="shortlisted">Shortlisted</option>
            <option value="rejected">Rejected</option>
            <option value="withdrawn">Withdrawn</option>
            <option value="awarded">Awarded</option>
          </SelectField>
          <TextField id="f-exp" label="Relevant experience contains" maxLength={100} value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} />
          <SelectField id="f-sort" label="Sort by" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </SelectField>
          <fieldset className="flex flex-wrap items-end gap-4 text-sm">
            <legend className="sr-only">Quick filters</legend>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={form.verified_only} onChange={(e) => setForm({ ...form, verified_only: e.target.checked })} /> Verified only</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={form.saved_only} onChange={(e) => setForm({ ...form, saved_only: e.target.checked })} /> Saved only</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={form.shortlisted_only} onChange={(e) => setForm({ ...form, shortlisted_only: e.target.checked })} /> Shortlisted only</label>
          </fieldset>
        </div>
        <div className="mt-3 flex gap-2">
          <Btn type="submit" variant="primary">Apply filters</Btn>
          <Btn type="button" onClick={() => { setForm(NO_FILTERS); setApplied(NO_FILTERS); setPage(1); }}>Clear</Btn>
        </div>
      </form>

      {rows.loading && <p className="text-sm text-muted">Loading proposals…</p>}
      {!rows.loading && list.length === 0 && <EmptyState>No proposals match these filters.</EmptyState>}

      {list.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full min-w-[900px] text-left text-sm">
            <caption className="sr-only">Proposals for this project, page {page} of {pages}</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-3 font-medium"><span className="sr-only">Compare</span></th>
                <th scope="col" className="px-3 py-3 font-medium">Company</th>
                <th scope="col" className="px-3 py-3 font-medium">Quotation</th>
                <th scope="col" className="px-3 py-3 font-medium">Duration</th>
                <th scope="col" className="px-3 py-3 font-medium">Experience</th>
                <th scope="col" className="px-3 py-3 font-medium">Rating</th>
                <th scope="col" className="px-3 py-3 font-medium">Status</th>
                <th scope="col" className="px-3 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line align-top">
              {list.map((r) => {
                const canReview = reviewOpen && (r.status === "submitted" || r.status === "shortlisted");
                const panelHere = openPanel?.id === r.proposal_id ? openPanel : null;
                return (
                  <tr key={r.proposal_id}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-accent"
                        aria-label={`Compare ${r.company_name}`}
                        checked={compare.includes(r.proposal_id)}
                        onChange={() => toggleCompare(r.proposal_id)}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium">{r.company_name}</div>
                      <div className="mt-1"><VerificationBadge status={r.company_verification} /></div>
                      {r.client_saved && <div className="mt-1 text-xs text-muted">Saved by you</div>}
                      <Link href={`/portal/client/projects/${id}/proposals/${r.proposal_id}`} className="mt-1 block text-xs font-semibold text-accent underline-offset-4 hover:underline">Open proposal</Link>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{r.price != null ? `${r.currency} ${Number(r.price).toLocaleString("en-IN")}` : "—"}</td>
                    <td className="px-3 py-3 tabular-nums">{r.timeline_weeks ? `${r.timeline_weeks} weeks` : "—"}</td>
                    <td className="max-w-xs px-3 py-3 text-muted"><span className="line-clamp-2">{r.relevant_experience || "Not stated"}</span></td>
                    <td className="px-3 py-3 text-xs">
                      <div>{r.avg_rating != null ? `${Number(r.avg_rating).toFixed(1)} of 5` : "No ratings yet"}</div>
                      <div className="text-muted">{r.completed_projects} completed</div>
                    </td>
                    <td className="px-3 py-3"><ProposalStatusBadge status={r.status} /></td>
                    <td className="px-3 py-3">
                      <div className="flex max-w-[16rem] flex-wrap gap-1.5">
                        {canReview && r.status === "submitted" && (
                          <Btn disabled={action.busy} onClick={() => run(() => clientReviewProposal(r.proposal_id, "shortlist"), "Shortlisted.")}>Shortlist</Btn>
                        )}
                        {canReview && r.status === "shortlisted" && (
                          <Btn disabled={action.busy} onClick={() => run(() => clientReviewProposal(r.proposal_id, "unshortlist"), "Removed from shortlist.")}>Unshortlist</Btn>
                        )}
                        {canReview && (
                          <ConfirmAction label="Reject" question={`Reject ${r.company_name}'s proposal? They will be told it was not selected.`} onRun={() => clientReviewProposal(r.proposal_id, "reject")} onDone={() => { rows.reload(); }} />
                        )}
                        <Btn disabled={action.busy} onClick={() => run(() => clientReviewProposal(r.proposal_id, r.client_saved ? "unsave" : "save"), r.client_saved ? "Removed from saved." : "Saved.")}>
                          {r.client_saved ? "Unsave" : "Save"}
                        </Btn>
                        {canReview && <Btn onClick={() => { setOpenPanel({ id: r.proposal_id, kind: "clarify" }); setPanelText(""); }}>Clarify</Btn>}
                        {canReview && <Btn onClick={() => { setOpenPanel({ id: r.proposal_id, kind: "revision" }); setPanelText(""); }}>Ask revision</Btn>}
                        {canReview && r.status === "shortlisted" && <Btn onClick={() => setOpenPanel({ id: r.proposal_id, kind: "meeting" })}>Request meeting</Btn>}
                        {r.status === "shortlisted" && !hasActiveAward && reviewOpen && (
                          <ConfirmAction label="Award" variant="primary" question={`Award this project to ${r.company_name} for ${r.currency ?? ""} ${Number(r.price ?? 0).toLocaleString("en-IN")}? The company must accept the award before work starts.`} onRun={() => awardProject(id, r.proposal_id)} onDone={() => { rows.reload(); awards.reload(); project.reload(); }} />
                        )}
                      </div>
                      {panelHere && (
                        <ActionPanel
                          proposalId={r.proposal_id}
                          kind={panelHere.kind}
                          companyName={r.company_name}
                          text={panelText}
                          setText={setPanelText}
                          onClose={closePanel}
                          onDone={() => { closePanel(); rows.reload(); meetings.reload(); }}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3 text-sm">
          <Btn disabled={page <= 1 || rows.loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Btn>
          <span className="text-muted">Page {page} of {pages}</span>
          <Btn disabled={page >= pages || rows.loading} onClick={() => setPage((p) => Math.min(pages, p + 1))}>Next</Btn>
        </nav>
      )}

      {compare.length >= 2 && <ComparePanel ids={compare} rows={list} onClear={() => setCompare([])} />}

      <MeetingsPanel
        meetings={meetings.data ?? []}
        loading={meetings.loading}
        error={meetings.error}
        companyFor={(proposalId) => list.find((r) => r.proposal_id === proposalId)?.company_name ?? "Company"}
        onChanged={() => meetings.reload()}
      />
    </div>
  );
}

function ActionPanel({
  proposalId, kind, companyName, text, setText, onClose, onDone,
}: {
  proposalId: string;
  kind: "clarify" | "revision" | "meeting";
  companyName: string;
  text: string;
  setText: (v: string) => void;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [when, setWhen] = useState("");
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [agenda, setAgenda] = useState("");
  const [link, setLink] = useState("");

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      if (kind === "meeting") {
        const parsed = meetingSchema.safeParse({ scheduled_at: when, time_zone: zone, agenda, meeting_link: link });
        if (!parsed.success) {
          setError(Object.values(zodErrors(parsed.error.issues))[0]);
          return;
        }
        await proposeMeeting(proposalId, { scheduled_at: parsed.data.scheduled_at, time_zone: parsed.data.time_zone, agenda: parsed.data.agenda, meeting_link: parsed.data.meeting_link });
      } else {
        if (text.trim().length < 3) {
          setError("Write what you need in a sentence or two.");
          return;
        }
        await clientReviewProposal(proposalId, kind === "clarify" ? "clarify" : "request_revision", text.trim());
      }
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-line bg-panel2 p-3 text-left" role="group" aria-label={kind === "meeting" ? `Request meeting with ${companyName}` : `Message to ${companyName}`}>
      {kind === "meeting" ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <TextField id={`mt-when-${proposalId}`} label="Date and time" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <TextField id={`mt-zone-${proposalId}`} label="Time zone" maxLength={64} value={zone} onChange={(e) => setZone(e.target.value)} />
          <TextField id={`mt-link-${proposalId}`} label="Meeting link (https)" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
          <TextField id={`mt-agenda-${proposalId}`} label="Agenda" maxLength={2000} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
        </div>
      ) : (
        <TextAreaField id={`pt-${proposalId}`} label={kind === "clarify" ? "What do you want clarified?" : "What should change in the proposal?"} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <p className="text-xs text-muted">Calendar invites are not sent automatically. The meeting time and link are shared in the app.</p>
      <ErrorAlert message={error} />
      <div className="flex gap-2">
        <Btn variant="primary" onClick={send} disabled={busy}>{busy ? "Sending…" : kind === "meeting" ? "Send request" : "Send"}</Btn>
        <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
      </div>
    </div>
  );
}

function ComparePanel({ ids, rows, onClear }: { ids: string[]; rows: ComparisonRow[]; onClear: () => void }) {
  const detail = useAsync(async () => Promise.all(ids.map((id) => getProposal(id))), [ids.join(",")]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.proposal_id, r])), [rows]);
  const cols = (detail.data ?? []).filter((p): p is ProposalRow => p !== null);

  return (
    <section aria-labelledby="compare" className={sectionCls}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="compare" className="text-sm font-semibold">Side-by-side comparison ({ids.length})</h2>
        <Btn onClick={onClear}>Clear comparison</Btn>
      </div>
      <ErrorAlert message={detail.error} />
      {detail.loading && <p className="text-sm text-muted">Loading comparison…</p>}
      {cols.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Comparison of selected proposals</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="w-40 px-2 py-2 font-medium">Field</th>
                {cols.map((p) => <th key={p.id} scope="col" className="px-2 py-2 font-medium">{byId.get(p.id)?.company_name ?? "Company"}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line align-top">
              <CompareRow label="Verification" cells={cols.map((p) => <VerificationBadge key={p.id} status={byId.get(p.id)?.company_verification ?? "pending"} />)} />
              <CompareRow label="Quotation" cells={cols.map((p) => (p.price != null ? `${p.currency} ${Number(p.price).toLocaleString("en-IN")}` : "—"))} />
              <CompareRow label="Estimated duration" cells={cols.map((p) => (p.timeline_weeks ? `${p.timeline_weeks} weeks` : "—"))} />
              <CompareRow label="Relevant experience" cells={cols.map((p) => p.relevant_experience || "Not stated")} />
              <CompareRow label="Proposed team" cells={cols.map((p) => (p.team_composition?.length ? p.team_composition.map((t) => `${t.count} × ${t.role}`).join(", ") : "Not stated"))} />
              <CompareRow label="Relevant portfolio" cells={cols.map((p) => (p.portfolio_refs?.length ? p.portfolio_refs.join(", ") : "Not stated"))} />
              <CompareRow label="Rating" cells={cols.map((p) => { const r = byId.get(p.id); return r?.avg_rating != null ? `${Number(r.avg_rating).toFixed(1)} of 5 (${r.review_count})` : "No ratings yet"; })} />
              <CompareRow label="Completed projects" cells={cols.map((p) => String(byId.get(p.id)?.completed_projects ?? 0))} />
              <CompareRow label="Proposal status" cells={cols.map((p) => <ProposalStatusBadge key={p.id} status={p.status} />)} />
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CompareRow({ label, cells }: { label: string; cells: React.ReactNode[] }) {
  return (
    <tr>
      <th scope="row" className="px-2 py-2 text-xs font-medium text-muted">{label}</th>
      {cells.map((c, i) => <td key={i} className="px-2 py-2">{c}</td>)}
    </tr>
  );
}

function MeetingsPanel({
  meetings, loading, error, companyFor, onChanged,
}: {
  meetings: { id: string; proposal_id: string; status: MeetingStatus; scheduled_at: string; proposed_by: "client" | "company"; time_zone: string; meeting_link: string | null; agenda: string }[];
  loading: boolean;
  error: string | null;
  companyFor: (proposalId: string) => string;
  onChanged: () => void;
}) {
  const action = useAction();
  const now = new Date();
  return (
    <section aria-labelledby="meetings" className={sectionCls}>
      <h2 id="meetings" className="mb-3 text-sm font-semibold">Meetings</h2>
      <ErrorAlert message={error} />
      {loading && <p className="text-sm text-muted">Loading meetings…</p>}
      <ErrorAlert message={action.error} />
      {!loading && meetings.length === 0 && <EmptyState>No meetings requested yet. Request one from a shortlisted company above.</EmptyState>}
      <ul className="space-y-3">
        {meetings.map((m) => {
          const when = new Date(m.scheduled_at);
          const acts = meetingActionsFor(m.status, "client", m.proposed_by, when, now);
          const responder = meetingResponder(m.status, m.proposed_by);
          return (
            <li key={m.id} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{companyFor(m.proposal_id)} · {fmtDateTime(m.scheduled_at)} <span className="text-xs text-muted">({m.time_zone})</span></div>
                <MeetingStatusBadge status={m.status} />
              </div>
              {m.agenda && <p className="mt-1 text-xs text-muted">Agenda: {m.agenda}</p>}
              {m.meeting_link && <p className="mt-1 text-xs"><a className="underline" href={m.meeting_link} target="_blank" rel="noopener noreferrer">Meeting link</a></p>}
              {responder === "client" && <p className="mt-1 text-xs text-warn">Waiting for your answer.</p>}
              {responder === "company" && <p className="mt-1 text-xs text-muted">Waiting for the company to answer.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {acts.includes("accept") && <Btn variant="primary" disabled={action.busy} onClick={() => action.run(async () => { await respondMeeting(m.id, "accept"); onChanged(); }, "Meeting accepted.")}>Accept</Btn>}
                {acts.includes("decline") && (
                  <ConfirmAction label="Decline" question="Decline this meeting time?" onRun={() => respondMeeting(m.id, "decline")} onDone={onChanged} />
                )}
                {acts.includes("complete") && <Btn disabled={action.busy} onClick={() => action.run(async () => { await respondMeeting(m.id, "complete"); onChanged(); }, "Marked as completed.")}>Mark completed</Btn>}
                {acts.includes("cancel") && (
                  <ConfirmAction label="Cancel meeting" question="Cancel this scheduled meeting?" onRun={() => respondMeeting(m.id, "cancel")} onDone={onChanged} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Card className="mt-4 text-xs text-muted">Scheduling is recorded in the app. No calendar invitations are sent or synced.</Card>
    </section>
  );
}
