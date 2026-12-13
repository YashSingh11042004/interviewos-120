"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Card, H, Stat } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { todayISO } from "@/lib/store";
import {
  CATEGORIES, MOCK_KEY, questionsFor,
  type Category, type Difficulty, type MockInterviewRecord, type Question,
} from "@/lib/interview/questions";
import { DIMENSIONS, evaluate, type Evaluation, type SelfRatings } from "@/lib/interview/evaluate";

const INIT: MockInterviewRecord[] = [];
const DIFFS: (Difficulty | "any")[] = ["any", "easy", "medium", "hard"];
const MINUTES: Record<Difficulty, number> = { easy: 5, medium: 10, hard: 15 };
const EMPTY_RATINGS = Object.fromEntries(DIMENSIONS.map((d) => [d, 3])) as SelfRatings;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function InterviewPage() {
  const [history, setHistory] = useLocal<MockInterviewRecord[]>(MOCK_KEY, INIT);
  const [category, setCategory] = useState<Category>("Python");
  const [difficulty, setDifficulty] = useState<Difficulty | "any">("any");
  const [question, setQuestion] = useState<Question | null>(null);
  const [answer, setAnswer] = useState("");
  const [ratings, setRatings] = useState<SelfRatings>(EMPTY_RATINGS);
  const [result, setResult] = useState<Evaluation | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [running, setRunning] = useState(false);
  const [pickCount, setPickCount] = useState(0);
  const [showOutline, setShowOutline] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const pool = useMemo(() => questionsFor(category, difficulty), [category, difficulty]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) { setRunning(false); return 0; }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  function start(skip?: string) {
    const options = pool.filter((x) => x.id !== skip);
    const list = options.length ? options : pool;
    if (!list.length) return;
    const q = list[pickCount % list.length];
    setPickCount((n) => n + 1);
    setQuestion(q);
    setAnswer("");
    setRatings(EMPTY_RATINGS);
    setResult(null);
    setShowOutline(false);
    setRemaining(MINUTES[q.difficulty] * 60);
    setRunning(true);
  }

  function submit() {
    if (!question) return;
    const ev = evaluate(question, answer, ratings);
    setResult(ev);
    setRunning(false);
    const rec: MockInterviewRecord = {
      id: `${question.id}-${Date.now()}`,
      date: todayISO(),
      category: question.category,
      difficulty: question.difficulty,
      score: ev.overall,
      missing: ev.missing,
    };
    setHistory((h) => [rec, ...h].slice(0, 200));
  }

  function reattempt() {
    setAnswer("");
    setResult(null);
    setShowOutline(false);
    if (question) { setRemaining(MINUTES[question.difficulty] * 60); setRunning(true); }
    setTimeout(() => textRef.current?.focus(), 0);
  }

  const avg = history.length ? Math.round(history.reduce((a, r) => a + r.score, 0) / history.length) : 0;
  const best = history.length ? Math.max(...history.map((r) => r.score)) : 0;
  const locked = result !== null;
  const timeUp = question !== null && !locked && remaining === 0;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-semibold">Interview Simulator</h1>
        <p className="text-sm text-muted">
          Free, offline scoring: your self-rating is blended with key-concept coverage and capped so a thin answer can never score high. Practice by writing the answer as you would say it.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Sessions" value={history.length} />
        <Stat label="Average" value={`${avg}%`} />
        <Stat label="Best" value={`${best}%`} />
      </div>

      <Card>
        <H>Setup</H>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            Category
            <select
              className="mt-1 block rounded-md border border-line bg-panel2 px-2 py-1.5 text-[13px] text-fg"
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
            >
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs text-muted">
            Difficulty
            <select
              className="mt-1 block rounded-md border border-line bg-panel2 px-2 py-1.5 text-[13px] text-fg"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty | "any")}
            >
              {DIFFS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          <Btn variant="primary" onClick={() => start()} disabled={!pool.length}>
            {question ? "New question" : "Start session"}
          </Btn>
          <span className="text-xs text-muted">{pool.length} question{pool.length === 1 ? "" : "s"} match</span>
        </div>
      </Card>

      {question && (
        <Card>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-muted">
              {question.category} · {question.difficulty}
            </div>
            <div
              role="timer"
              aria-live="off"
              className={`font-mono text-lg tabular-nums ${remaining <= 30 && !locked ? "text-red-400" : ""}`}
            >
              {locked ? "Done" : fmt(remaining)}
            </div>
          </div>
          <p className="text-[15px] font-medium">{question.prompt}</p>

          <label htmlFor="answer" className="mt-3 block text-xs text-muted">Your answer (code, pseudo-code or prose)</label>
          <textarea
            id="answer"
            ref={textRef}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            readOnly={locked}
            spellCheck={false}
            rows={12}
            className="mt-1 w-full resize-y rounded-md border border-line bg-panel2 p-3 font-mono text-[13px] leading-relaxed text-fg outline-none focus:border-accent"
            placeholder="Think aloud: approach, complexity, edge cases, trade-offs..."
          />
          <div className="mt-1 text-xs text-muted">
            {answer.trim() ? answer.trim().split(/\s+/).length : 0} words
            {timeUp && <span className="ml-2 text-red-400">Time is up. Submit what you have.</span>}
          </div>

          {!locked && (
            <>
              <H>Self-rate honestly (0-5)</H>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {DIMENSIONS.map((d) => (
                  <label key={d} className="flex items-center justify-between gap-2 text-xs capitalize text-muted">
                    {d}
                    <input
                      type="range" min={0} max={5} step={1}
                      value={ratings[d]}
                      onChange={(e) => setRatings((r) => ({ ...r, [d]: Number(e.target.value) }))}
                      aria-label={`${d} self rating`}
                    />
                    <span className="w-4 font-mono text-fg">{ratings[d]}</span>
                  </label>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Btn variant="primary" onClick={submit}>Submit answer</Btn>
                <Btn variant="ghost" onClick={() => setRunning((r) => !r)} disabled={remaining === 0}>
                  {running ? "Pause" : "Resume"}
                </Btn>
              </div>
            </>
          )}
        </Card>
      )}

      {question && result && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <H>Result</H>
            <div className="font-mono text-2xl tabular-nums">{result.overall}%</div>
          </div>

          <div className="space-y-2">
            {DIMENSIONS.map((d) => (
              <div key={d} className="flex items-center gap-3 text-xs">
                <span className="w-40 capitalize text-muted">{d}</span>
                <div className="h-2 flex-1 overflow-hidden rounded bg-panel2">
                  <div className="h-full bg-accent" style={{ width: `${(result.dims[d] / 5) * 100}%` }} />
                </div>
                <span className="w-8 text-right font-mono">{result.dims[d].toFixed(1)}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <H>Feedback</H>
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
            <div>
              <H>Missing concepts</H>
              {result.missing.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {result.missing.map((m) => (
                    <span key={m} className="rounded border border-line bg-panel2 px-2 py-0.5 text-xs">{m}</span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">All key concepts mentioned.</p>
              )}
              {result.covered.length > 0 && (
                <p className="mt-2 text-xs text-muted">Covered: {result.covered.join(", ")}</p>
              )}
            </div>
          </div>

          <div className="mt-4">
            <H>Suggested revision</H>
            <ul className="list-disc space-y-1 pl-4 text-sm">
              {result.revision.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>

          <div className="mt-4">
            <H>Expect these follow-ups</H>
            <ul className="list-disc space-y-1 pl-4 text-sm">
              {question.followUps.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </div>

          <div className="mt-4">
            <Btn variant="ghost" onClick={() => setShowOutline((s) => !s)}>
              {showOutline ? "Hide" : "Show"} model answer outline
            </Btn>
            {showOutline && (
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {question.outline.map((o) => <li key={o}>{o}</li>)}
              </ol>
            )}
          </div>

          <div className="mt-4 flex gap-2">
            <Btn variant="primary" onClick={reattempt}>Reattempt</Btn>
            <Btn onClick={() => start(question.id)}>Next question</Btn>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <H>History</H>
          {history.length > 0 && (
            <Btn variant="ghost" onClick={() => setHistory(() => [])}>Clear</Btn>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-muted">No sessions yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {history.slice(0, 15).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span>
                  <span className="font-mono text-xs text-muted">{r.date}</span>{" "}
                  {r.category} · {r.difficulty}
                </span>
                <span className="flex items-center gap-3">
                  {r.missing.length > 0 && (
                    <span className="hidden max-w-xs truncate text-xs text-muted sm:inline">
                      missing: {r.missing.slice(0, 3).join(", ")}
                    </span>
                  )}
                  <span className="font-mono tabular-nums">{r.score}%</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
