"use client";
import { useState } from "react";
import { Card, H, Stat, Btn } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { todayISO } from "@/lib/store";
import { JOBS_KEY, LOCATIONS, STATUSES, type Job, type SalaryFlag, type Status } from "@/lib/jobs/types";

const INIT: Job[] = [];
const blank = (): Job => ({
  id: "", company: "", title: "", url: "", location: "Ahmedabad", salaryMin: "", salaryMax: "", salaryFlag: "undisclosed",
  experience: "", skills: "", appliedDate: "", referral: "", status: "Wishlist", interviewDates: "", questions: "",
  feedback: "", followUp: "", offer: "", notes: "",
});
const inp = "w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm";
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : "");

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs text-muted">{label}<div className="mt-1 text-fg">{children}</div></label>;
}

export default function JobsPage() {
  const [jobs, setJobs] = useLocal<Job[]>(JOBS_KEY, INIT);
  const [form, setForm] = useState<Job | null>(null);
  const [view, setView] = useState<"table" | "kanban">("table");
  const today = todayISO();

  const set = <K extends keyof Job>(k: K, v: Job[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const save = () => {
    if (!form || !form.company.trim() || !form.title.trim()) return;
    const f = form;
    setJobs((p) => (f.id ? p.map((j) => (j.id === f.id ? f : j)) : [...p, { ...f, id: crypto.randomUUID() }]));
    setForm(null);
  };
  const del = (id: string) => { if (confirm("Delete this application?")) setJobs((p) => p.filter((j) => j.id !== id)); };
  const move = (id: string, status: Status) => setJobs((p) => p.map((j) => (j.id === id ? { ...j, status } : j)));

  const applied = jobs.filter((j) => !["Wishlist"].includes(j.status));
  const interviewed = jobs.filter((j) => ["Interview", "Offer"].includes(j.status) || j.interviewDates.trim());
  const conv = applied.length ? Math.round((interviewed.length / applied.length) * 100) : 0;
  const due = jobs.filter((j) => j.followUp && j.followUp <= today && !["Rejected", "Withdrawn", "Offer"].includes(j.status))
    .sort((a, b) => a.followUp.localeCompare(b.followUp));

  const salary = (j: Job) => {
    const r = j.salaryMin || j.salaryMax ? `${j.salaryMin || "?"}-${j.salaryMax || "?"} LPA` : "";
    return `${r} (${j.salaryFlag})`.trim();
  };

  const Actions = ({ j }: { j: Job }) => (
    <div className="flex gap-1">
      <Btn onClick={() => setForm(j)} aria-label={`Edit ${j.company}`}>Edit</Btn>
      <Btn variant="ghost" onClick={() => del(j.id)} aria-label={`Delete ${j.company}`}>Delete</Btn>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Job Tracker</h1>
        <div className="flex gap-2">
          <Btn onClick={() => setView(view === "table" ? "kanban" : "table")}>{view === "table" ? "Kanban view" : "Table view"}</Btn>
          <Btn variant="primary" onClick={() => setForm(blank())}>Add application</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Tracked" value={jobs.length} />
        <Stat label="Applied" value={applied.length} sub="excludes wishlist" />
        <Stat label="Interview conversion" value={`${conv}%`} sub={`${interviewed.length} of ${applied.length} applied`} />
        <Stat label="Offers" value={jobs.filter((j) => j.status === "Offer").length} />
      </div>

      <Card>
        <H>Follow-ups due</H>
        {due.length === 0 ? <p className="text-sm text-muted">Nothing due.</p> : (
          <ul className="space-y-1 text-sm">
            {due.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><span className="text-warn">{j.followUp}</span> - {j.company}, {j.title} ({j.status})</span>
                <Btn onClick={() => setForm(j)}>Open</Btn>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {form && (
        <Card>
          <H>{form.id ? "Edit application" : "New application"}</H>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Company *"><input className={inp} value={form.company} onChange={(e) => set("company", e.target.value)} /></Field>
            <Field label="Title *"><input className={inp} value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
            <Field label="Job URL"><input className={inp} value={form.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" /></Field>
            <Field label="Location">
              <select className={inp} value={form.location} onChange={(e) => set("location", e.target.value)}>
                {LOCATIONS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="Salary min (LPA)"><input className={inp} value={form.salaryMin} onChange={(e) => set("salaryMin", e.target.value)} /></Field>
            <Field label="Salary max (LPA)"><input className={inp} value={form.salaryMax} onChange={(e) => set("salaryMax", e.target.value)} /></Field>
            <Field label="Salary information type">
              <select className={inp} value={form.salaryFlag} onChange={(e) => set("salaryFlag", e.target.value as SalaryFlag)}>
                <option value="stated">Stated in posting</option>
                <option value="estimated">Estimated (my guess)</option>
                <option value="undisclosed">Undisclosed</option>
              </select>
            </Field>
            <Field label="Experience required"><input className={inp} value={form.experience} onChange={(e) => set("experience", e.target.value)} /></Field>
            <Field label="Skills (comma separated)"><input className={inp} value={form.skills} onChange={(e) => set("skills", e.target.value)} /></Field>
            <Field label="Applied date"><input type="date" className={inp} value={form.appliedDate} onChange={(e) => set("appliedDate", e.target.value)} /></Field>
            <Field label="Referral contact"><input className={inp} value={form.referral} onChange={(e) => set("referral", e.target.value)} /></Field>
            <Field label="Status">
              <select className={inp} value={form.status} onChange={(e) => set("status", e.target.value as Status)}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Follow-up date"><input type="date" className={inp} value={form.followUp} onChange={(e) => set("followUp", e.target.value)} /></Field>
            <Field label="Interview dates (one per line)"><textarea rows={2} className={inp} value={form.interviewDates} onChange={(e) => set("interviewDates", e.target.value)} /></Field>
            <Field label="Interview questions asked"><textarea rows={2} className={inp} value={form.questions} onChange={(e) => set("questions", e.target.value)} /></Field>
            <Field label="Feedback"><textarea rows={2} className={inp} value={form.feedback} onChange={(e) => set("feedback", e.target.value)} /></Field>
            <Field label="Offer details"><textarea rows={2} className={inp} value={form.offer} onChange={(e) => set("offer", e.target.value)} /></Field>
            <Field label="Notes"><textarea rows={2} className={inp} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          </div>
          <div className="mt-3 flex gap-2">
            <Btn variant="primary" onClick={save} disabled={!form.company.trim() || !form.title.trim()}>Save</Btn>
            <Btn onClick={() => setForm(null)}>Cancel</Btn>
          </div>
        </Card>
      )}

      {jobs.length === 0 ? (
        <Card><p className="text-sm text-muted">No applications yet. Add the roles you are actually tracking; nothing is prefilled.</p></Card>
      ) : view === "table" ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr><th className="p-2">Company</th><th className="p-2">Title</th><th className="p-2">Location</th><th className="p-2">Salary</th><th className="p-2">Applied</th><th className="p-2">Status</th><th className="p-2">Follow-up</th><th className="p-2"></th></tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t border-line align-top">
                  <td className="p-2">{j.company}</td>
                  <td className="p-2">{safeUrl(j.url) ? <a className="text-accent underline" href={safeUrl(j.url)} target="_blank" rel="noopener noreferrer">{j.title}</a> : j.title}</td>
                  <td className="p-2">{j.location}</td>
                  <td className="p-2">{salary(j)}</td>
                  <td className="p-2">{j.appliedDate || "-"}</td>
                  <td className="p-2">
                    <select aria-label={`Status for ${j.company}`} className={inp} value={j.status} onChange={(e) => move(j.id, e.target.value as Status)}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-2">{j.followUp || "-"}</td>
                  <td className="p-2"><Actions j={j} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-4 lg:grid-cols-7">
          {STATUSES.map((s) => (
            <div key={s} className="space-y-2">
              <H>{s} ({jobs.filter((j) => j.status === s).length})</H>
              {jobs.filter((j) => j.status === s).map((j) => (
                <Card key={j.id} className="space-y-2 p-3 text-sm">
                  <div className="font-medium">{j.company}</div>
                  <div className="text-muted">{j.title}</div>
                  <div className="text-xs text-muted">{j.location} | {salary(j)}</div>
                  <select aria-label={`Move ${j.company}`} className={inp} value={j.status} onChange={(e) => move(j.id, e.target.value as Status)}>
                    {STATUSES.map((x) => <option key={x}>{x}</option>)}
                  </select>
                  <Actions j={j} />
                </Card>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
