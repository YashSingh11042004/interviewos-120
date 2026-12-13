"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Card, H } from "@/components/ui";
import { CURRICULUM } from "@/lib/curriculum";

export type Topic = "python" | "sql" | "backend" | "ai" | "agentic";

const KEYWORDS: Record<Topic, string[]> = {
  python: ["python", "pytest", "asyncio", "pydantic", "typing", "decorator", "generator"],
  sql: ["sql", "postgres", "query", "index", "join", "transaction", "schema", "pgvector"],
  backend: ["api", "fastapi", "docker", "backend", "auth", "cache", "redis", "queue", "deploy", "rest", "http"],
  ai: ["llm", "rag", "embedding", "prompt", "retrieval", "bedrock", "eval", "vector", "chunk", "token"],
  agentic: ["agent", "langgraph", "mcp", "tool call", "tool-call", "multi-agent", "orchestrat", "planner"],
};
const hasWord = (text: string, kw: string) => {
  const t = text.toLowerCase();
  return kw.length <= 3 ? new RegExp(`\\b${kw}\\b`).test(t) : t.includes(kw);
};

export function TopicHub({ topic, title, blurb }: { topic: Topic; title: string; blurb: string }) {
  const days = useMemo(() => {
    const kws = KEYWORDS[topic];
    return CURRICULUM.filter((d) => {
      const text = [d.title, ...d.blocks.map((b) => b.title), ...d.objectives].join(" \n ");
      return kws.some((k) => hasWord(text, k));
    });
  }, [topic]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{blurb}</p>
        <p className="mt-2 flex gap-4 text-sm">
          <Link className="text-accent underline" href="/roadmap">Open Roadmap</Link>
          <Link className="text-accent underline" href="/today">Today&apos;s mission</Link>
        </p>
      </div>
      <section>
        <H>{days.length} matching days</H>
        {days.length === 0 && <Card className="text-sm text-muted">No days match this topic.</Card>}
        <div className="space-y-3">
          {days.map((d) => (
            <Card key={d.day}>
              <div className="font-mono text-xs text-muted">DAY {d.day} · PHASE {d.phase}</div>
              <div className="font-medium">{d.title}</div>
              <ul className="mt-1 list-disc pl-5 text-sm text-muted">
                {d.objectives.slice(0, 3).map((o) => <li key={o}>{o}</li>)}
              </ul>
              {d.interviewQuestions.length > 0 && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-accent">Interview questions ({d.interviewQuestions.length})</summary>
                  <ul className="mt-1 list-disc pl-5">{d.interviewQuestions.map((q) => <li key={q}>{q}</li>)}</ul>
                </details>
              )}
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
