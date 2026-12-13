"use client";
import { useMemo, useState } from "react";
import { Card, H, Btn } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";

type Facts = { name: string; role: string; years: string; skills: string; company: string; project: string; problem: string; situation: string; task: string; action: string; result: string; tech: string; target: string; contact: string; referrer: string; notice: string; current: string; expected: string };
const INIT: Facts = { name: "", role: "", years: "", skills: "", company: "", project: "", problem: "", situation: "", task: "", action: "", result: "", tech: "", target: "", contact: "", referrer: "", notice: "", current: "", expected: "" };
const inp = "w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm";

const STOP = new Set("a an the and or of to in for on with at by from as is are be we you our your will this that it their they have has can who must should about into more other such than also using use work working team ability experience years year strong good excellent etc".split(" "));
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.\s/-]/g, " ").split(/\s+/).map((w) => w.replace(/^[.\-/]+|[.\-/]+$/g, "")).filter((w) => w.length > 1 && !STOP.has(w));
const SECTIONS: [string, RegExp][] = [
  ["Summary/Objective", /\b(summary|objective|profile)\b/i], ["Experience", /\b(experience|employment|work history)\b/i],
  ["Education", /\beducation\b/i], ["Skills", /\bskills\b/i], ["Projects", /\bprojects?\b/i],
  ["Email", /[\w.+-]+@[\w-]+\.[\w.]+/], ["Phone", /(\+?\d[\d\s-]{8,})/],
];
const CHECKLIST = [
  "Mirror exact keywords from the job description only where they are true for you.",
  "Put the most relevant project/experience at the top.",
  "Quantify results with numbers you can defend in an interview.",
  "Remove skills you cannot discuss for 5 minutes.",
  "Use standard headings: Experience, Education, Skills, Projects.",
  "Keep to 1 page (under ~3 years experience) or 2 pages maximum.",
  "Use a simple single-column layout; avoid tables/images that ATS may misparse.",
  "Check links work, and spelling and tense are consistent.",
  "Save as PDF unless the portal asks otherwise; name it Firstname_Lastname_Role.pdf.",
];

const v = (s: string, ph: string) => s.trim() || `[${ph}]`;

function Out({ title, text }: { title: string; text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between"><H>{title}</H>
        <Btn onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } }}>{done ? "Copied" : "Copy"}</Btn>
      </div>
      <pre className="whitespace-pre-wrap text-sm">{text}</pre>
    </Card>
  );
}

export default function ResumePage() {
  const [f, setF] = useLocal<Facts>("resume-facts", INIT);
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [ran, setRan] = useState(false);
  const set = (k: keyof Facts, val: string) => setF((p) => ({ ...p, [k]: val }));
  const field = (k: keyof Facts, label: string, area = false) => (
    <label className="block text-xs text-muted">{label}
      {area ? <textarea rows={2} className={`${inp} mt-1 text-fg`} value={f[k]} onChange={(e) => set(k, e.target.value)} />
        : <input className={`${inp} mt-1 text-fg`} value={f[k]} onChange={(e) => set(k, e.target.value)} />}
    </label>
  );

  const ats = useMemo(() => {
    if (!ran) return null;
    const r = new Set(tokens(resume));
    const freq = new Map<string, number>();
    tokens(jd).forEach((w) => freq.set(w, (freq.get(w) ?? 0) + 1));
    const kws = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 40);
    const matched = kws.filter((w) => r.has(w));
    const missing = kws.filter((w) => !r.has(w));
    const words = resume.trim().split(/\s+/).filter(Boolean).length;
    return { matched, missing, words, total: kws.length, sections: SECTIONS.map(([n, re]) => [n, re.test(resume)] as const) };
  }, [ran, resume, jd]);

  const intro = `Hi, I'm ${v(f.name, "your name")}, ${f.years.trim() ? `with ${f.years.trim()} of experience as ` : ""}a ${v(f.role, "your role")}. My main skills are ${v(f.skills, "skills you can demonstrate")}. Recently at ${v(f.company, "company/college")}, I worked on ${v(f.project, "project")}, where ${v(f.result, "a result you can back up")}. I'm now looking for ${v(f.target, "the kind of role you want")}, and I'm interested in this opportunity because [your honest reason].`;
  const proj = `PROJECT: ${v(f.project, "project name")} (${v(f.company, "company/college")})
Problem: ${v(f.problem, "what problem did it solve and for whom")}
Tech: ${v(f.tech, "technologies you actually used")}
My contribution: ${v(f.action, "what YOU personally built or decided")}
Outcome: ${v(f.result, "measurable result, only if true")}

STAR
Situation: ${v(f.situation, "context")}
Task: ${v(f.task, "your responsibility")}
Action: ${v(f.action, "steps you took")}
Result: ${v(f.result, "outcome")}
Be ready to explain: trade-offs, what you would change, and what went wrong.`;
  const sign = `\n\nThanks,\n${v(f.name, "your name")}\n${v(f.contact, "LinkedIn / email / phone")}`;
  const msgs: [string, string][] = [
    ["Recruiter message", `Hi [recruiter name],\n\nI'm ${v(f.name, "your name")}, a ${v(f.role, "your role")} with experience in ${v(f.skills, "skills")}. I saw the ${v(f.target, "role title")} opening at [company] and my work on ${v(f.project, "project")} seems relevant. My resume is attached. Could we speak briefly about the role?${sign}`],
    ["Referral request", `Hi ${v(f.referrer, "contact name")},\n\nHope you're well. I'm exploring the ${v(f.target, "role title")} role at [company] (link: [job URL]). My background in ${v(f.skills, "skills")} and ${v(f.project, "project")} seems relevant. If you're comfortable, would you be able to refer me? I'm happy to share my resume and a short summary. No worries if not.${sign}`],
    ["HR follow-up", `Hi [HR name],\n\nI applied for ${v(f.target, "role title")} on [date] and wanted to follow up on the status. Please let me know if you need anything further from me.${sign}`],
  ];
  const scripts: [string, string][] = [
    ["Notice period", `"My current notice period is ${v(f.notice, "X days/months")}. I [can / will try to] negotiate an earlier release with my current employer, but I can't promise it. I'd rather give you an honest timeline. I could join by [date] if that works."`],
    ["Salary negotiation", `"Thank you for the offer. I'm excited about the role. Based on my skills and the scope discussed, I was hoping for around ${v(f.expected, "your expected CTC")}. My current CTC is ${v(f.current, "current CTC, only if you choose to share")}. Is there flexibility on the fixed component or joining bonus?"\n\nTips: research market ranges from sources you trust, be polite, never state numbers you can't justify, and get the final offer in writing.`],
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Resume Studio</h1>
      <p className="text-sm text-muted">Everything runs locally in your browser. Outputs are templates filled from what you enter; placeholders in [brackets] remain until you provide truthful details. Never claim experience you don&apos;t have.</p>

      <Card className="space-y-3">
        <H>ATS keyword checker</H>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-xs text-muted">Resume text<textarea rows={8} className={`${inp} mt-1 text-fg`} value={resume} onChange={(e) => { setResume(e.target.value); setRan(false); }} /></label>
          <label className="block text-xs text-muted">Job description<textarea rows={8} className={`${inp} mt-1 text-fg`} value={jd} onChange={(e) => { setJd(e.target.value); setRan(false); }} /></label>
        </div>
        <Btn variant="primary" onClick={() => setRan(true)} disabled={!resume.trim() || !jd.trim()}>Analyze</Btn>
        {ats && (
          <div className="space-y-2 text-sm">
            <p>Matched {ats.matched.length} of top {ats.total} job-description terms. Resume length: {ats.words} words {ats.words < 250 ? "(short)" : ats.words > 900 ? "(long; aim for 1-2 pages)" : "(reasonable)"}.</p>
            <p><span className="text-good">Matched:</span> {ats.matched.join(", ") || "none"}</p>
            <p><span className="text-warn">Missing:</span> {ats.missing.join(", ") || "none"}</p>
            <p className="text-xs text-muted">Add a missing term only if it is true for you. Simple word matching; real ATS behaviour varies.</p>
            <ul className="flex flex-wrap gap-2">{ats.sections.map(([n, ok]) => <li key={n} className={`rounded border border-line px-2 py-0.5 ${ok ? "text-good" : "text-bad"}`}>{ok ? "Found" : "Missing"}: {n}</li>)}</ul>
          </div>
        )}
      </Card>

      <Card>
        <H>Tailoring checklist</H>
        <ul className="list-disc space-y-1 pl-5 text-sm">{CHECKLIST.map((c) => <li key={c}>{c}</li>)}</ul>
      </Card>

      <Card className="space-y-3">
        <H>Your facts (saved locally)</H>
        <div className="grid gap-3 md:grid-cols-3">
          {field("name", "Name")}{field("role", "Current role / title")}{field("years", "Experience (e.g. 2 years)")}
          {field("skills", "Key skills")}{field("company", "Company / college")}{field("project", "Project name")}
          {field("target", "Target role")}{field("contact", "Contact / LinkedIn")}{field("referrer", "Referrer name")}
          {field("notice", "Notice period")}{field("current", "Current CTC")}{field("expected", "Expected CTC")}
          {field("tech", "Tech used")}{field("problem", "Problem solved", true)}{field("situation", "STAR: Situation", true)}
          {field("task", "STAR: Task", true)}{field("action", "STAR: Action (what you did)", true)}{field("result", "STAR: Result", true)}
        </div>
        <Btn variant="ghost" onClick={() => setF(() => INIT)}>Clear facts</Btn>
      </Card>

      <Out title="Self-introduction" text={intro} />
      <Out title="Project explanation (STAR)" text={proj} />
      {msgs.map(([t, x]) => <Out key={t} title={t} text={x} />)}
      {scripts.map(([t, x]) => <Out key={t} title={`${t} script`} text={x} />)}
    </div>
  );
}
