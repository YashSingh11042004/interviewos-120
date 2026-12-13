"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Card, H, Stat, Btn } from "@/components/ui";
import CodeEditor from "@/components/CodeEditor";
import { useLocal } from "@/lib/useLocal";
import { todayISO } from "@/lib/store";
import { newItem, review, mastery, type RevisionItem } from "@/lib/engine/spaced-repetition";
import { DSA_PROBLEMS, DSA_TOTAL, PATTERNS, type Difficulty, type DsaProblem } from "@/lib/dsa/problems";

type DsaRev = RevisionItem & { title: string; pattern: string; solved: boolean };
interface Own { notes: string; solution: string }

const REV_INIT: Record<string, DsaRev> = {};
const OWN_INIT: Record<string, Own> = {};
const DIFFS: Difficulty[] = ["Easy", "Medium", "Hard"];
const diffColor: Record<Difficulty, string> = { Easy: "text-green-400", Medium: "text-yellow-400", Hard: "text-red-400" };

const field = "rounded-md border border-line bg-panel2 px-2 py-1.5 text-[13px] text-fg focus:outline-none focus:ring-1 focus:ring-accent";

export default function DsaPage() {
  const [revs, setRevs] = useLocal("dsa-revisions", REV_INIT);
  const [own, setOwn] = useLocal("dsa-own", OWN_INIT);
  const [today] = useState(() => todayISO());

  const [q, setQ] = useState("");
  const [pat, setPat] = useState<string>("All");
  const [diff, setDiff] = useState<string>("All");
  const [sel, setSel] = useState<string>(DSA_PROBLEMS[0].id);
  const [hints, setHints] = useState<Record<string, number>>({});
  const [unlocked, setUnlocked] = useState<Record<string, boolean>>({});
  const [solved, setSolved] = useState(true);
  const [mins, setMins] = useState("20");
  const [conf, setConf] = useState(3);
  const [flash, setFlash] = useState("");

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return DSA_PROBLEMS.filter(
      (p) =>
        (pat === "All" || p.pattern === pat) &&
        (diff === "All" || p.difficulty === diff) &&
        (!t || p.title.toLowerCase().includes(t) || String(p.num) === t),
    );
  }, [q, pat, diff]);

  const p: DsaProblem = DSA_PROBLEMS.find((x) => x.id === sel) ?? DSA_PROBLEMS[0];
  const rev = revs[p.id];
  const o = own[p.id] ?? { notes: "", solution: "" };
  const level = hints[p.id] ?? 0;
  const open = !!unlocked[p.id];

  const attempted = DSA_PROBLEMS.filter((x) => (revs[x.id]?.attempts ?? 0) > 0).length;
  const due = Object.values(revs).filter((r) => r.nextDue <= today).length;
  const strong = Object.values(revs).filter((r) => mastery(r) >= 3).length;

  const progress = PATTERNS.map((pt) => {
    const all = DSA_PROBLEMS.filter((x) => x.pattern === pt);
    return { pt, total: all.length, done: all.filter((x) => (revs[x.id]?.attempts ?? 0) > 0).length };
  });

  const setOwnField = (k: keyof Own, v: string) =>
    setOwn((prev) => ({ ...prev, [p.id]: { ...(prev[p.id] ?? { notes: "", solution: "" }), [k]: v } }));

  const logAttempt = () => {
    const minutes = Math.max(0, Math.round(Number(mins) || 0));
    const date = todayISO();
    setRevs((prev) => {
      const base: DsaRev = prev[p.id] ?? { ...newItem(p.id, date), title: p.title, pattern: p.pattern, solved: false };
      const next = review(base, { correct: solved, confidence: conf, minutes, date });
      return { ...prev, [p.id]: { ...base, ...next, title: p.title, pattern: p.pattern, solved } };
    });
    setFlash(`Logged. Next review scheduled; see Revision.`);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">DSA practice</h1>
        <p className="text-sm text-muted">{DSA_TOTAL} curated interview problems. Attempt first, reveal hints one at a time, then compare with the optimal solution.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Attempted" value={`${attempted}/${DSA_TOTAL}`} />
        <Stat label="Due for review" value={due} />
        <Stat label="Solid (mastery 3+)" value={strong} />
        <Stat label="Patterns touched" value={`${progress.filter((x) => x.done > 0).length}/${PATTERNS.length}`} />
      </div>

      <Card>
        <H>Progress by pattern</H>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {progress.map((x) => (
            <button key={x.pt} onClick={() => setPat(x.pt)} className="text-left" aria-label={`Filter by ${x.pt}`}>
              <div className="flex justify-between text-xs">
                <span className={pat === x.pt ? "text-accent" : ""}>{x.pt}</span>
                <span className="font-mono text-muted">{x.done}/{x.total}</span>
              </div>
              <div className="mt-1 h-1.5 rounded bg-panel2">
                <div className="h-1.5 rounded bg-accent" style={{ width: `${x.total ? (x.done / x.total) * 100 : 0}%` }} />
              </div>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card className="space-y-3">
          <input className={clsx(field, "w-full")} placeholder="Search title or number" aria-label="Search problems" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex gap-2">
            <select className={clsx(field, "flex-1")} aria-label="Pattern" value={pat} onChange={(e) => setPat(e.target.value)}>
              <option>All</option>
              {PATTERNS.map((x) => <option key={x}>{x}</option>)}
            </select>
            <select className={field} aria-label="Difficulty" value={diff} onChange={(e) => setDiff(e.target.value)}>
              <option>All</option>
              {DIFFS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          <div className="text-xs text-muted">{filtered.length} shown</div>
          <ul className="max-h-[70vh] space-y-1 overflow-y-auto pr-1">
            {filtered.map((x) => {
              const r = revs[x.id];
              return (
                <li key={x.id}>
                  <button
                    onClick={() => { setSel(x.id); setFlash(""); }}
                    className={clsx("flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left text-[13px]", sel === x.id ? "border-accent bg-panel2" : "border-transparent hover:bg-panel2")}
                  >
                    <span className="truncate">{x.num}. {x.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs">
                      {r && r.attempts > 0 && <span className={r.solved ? "text-green-400" : "text-yellow-400"}>{r.solved ? "done" : "retry"}</span>}
                      <span className={diffColor[x.difficulty]}>{x.difficulty[0]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && <li className="text-sm text-muted">No problems match.</li>}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{p.num}. {p.title}</h2>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  <span className={diffColor[p.difficulty]}>{p.difficulty}</span>
                  <span className="text-muted">{p.pattern}</span>
                  {rev && <span className="text-muted">attempts {rev.attempts} | next review {rev.nextDue}</span>}
                </div>
              </div>
              <a href={p.source} target="_blank" rel="noopener noreferrer" className="text-[13px] text-accent underline">Open on LeetCode</a>
            </div>
            <div className="text-sm"><b>Constraints:</b> {p.constraints}</div>
            <div className="rounded-md bg-panel2 p-2 font-mono text-xs">{p.example}</div>

            <div className="space-y-2">
              <H>Hints</H>
              {level >= 1 && <p className="text-sm"><b>Hint 1:</b> {p.hint1}</p>}
              {level >= 2 && <p className="text-sm"><b>Hint 2:</b> {p.hint2}</p>}
              <div className="flex gap-2">
                <Btn disabled={level >= 2} onClick={() => setHints((h) => ({ ...h, [p.id]: level + 1 }))}>
                  {level === 0 ? "Show hint 1" : level === 1 ? "Show hint 2" : "No more hints"}
                </Btn>
                {level > 0 && <Btn variant="ghost" onClick={() => setHints((h) => ({ ...h, [p.id]: 0 }))}>Hide hints</Btn>}
              </div>
            </div>
          </Card>

          <Card className="space-y-2">
            <H>Your work</H>
            <label className="block text-xs text-muted" htmlFor="notes">Notes (pattern, insight, mistakes)</label>
            <textarea id="notes" className={clsx(field, "h-20 w-full")} value={o.notes} onChange={(e) => setOwnField("notes", e.target.value)} />
            <label className="block text-xs text-muted" htmlFor="sol">Your solution</label>
            <CodeEditor id="sol" value={o.solution} onChange={(v) => setOwnField("solution", v)} height={192} defaultLanguage="python" />
            <div className="text-xs text-muted">Saved automatically in this browser. Code is never executed.</div>
          </Card>

          <Card className="space-y-3">
            <H>Log attempt</H>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={solved} onChange={(e) => setSolved(e.target.checked)} /> Solved</label>
              <label className="flex items-center gap-2">Minutes
                <input type="number" min={0} className={clsx(field, "w-20")} value={mins} onChange={(e) => setMins(e.target.value)} />
              </label>
              <div className="flex items-center gap-1" role="group" aria-label="Confidence 1 to 5">
                <span className="mr-1">Confidence</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} aria-pressed={conf === n} onClick={() => setConf(n)} className={clsx("h-7 w-7 rounded-md border text-[13px]", conf === n ? "border-accent bg-accent text-black" : "border-line bg-panel2")}>{n}</button>
                ))}
              </div>
              <Btn variant="primary" onClick={logAttempt}>Log attempt</Btn>
            </div>
            {flash && <div role="status" className="text-xs text-accent">{flash}</div>}
          </Card>

          <Card className="space-y-3">
            <H>Optimal solution</H>
            {!open ? (
              <div className="space-y-2 text-sm">
                <p className="text-muted">Locked. Try the problem first, then confirm to see the approach and code.</p>
                <Btn onClick={() => setUnlocked((u) => ({ ...u, [p.id]: true }))}>I have attempted this</Btn>
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <p><b>Approach:</b> {p.approach}</p>
                <pre className="overflow-x-auto rounded-md bg-panel2 p-3 font-mono text-xs"><code>{p.python}</code></pre>
                <p><b>Time:</b> {p.time} &nbsp; <b>Space:</b> {p.space}</p>
                <p><b>Common mistakes:</b> {p.mistakes}</p>
                <p><b>Follow-up:</b> {p.followUp}</p>
                <Btn variant="ghost" onClick={() => setUnlocked((u) => ({ ...u, [p.id]: false }))}>Lock again</Btn>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
