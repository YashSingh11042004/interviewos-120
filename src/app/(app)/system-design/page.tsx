"use client";
import { useState } from "react";
import { Card, H } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";

interface Topic { id: string; title: string; group: "Software" | "AI"; focus: string; points: string[] }

const T = (id: string, title: string, group: Topic["group"], focus: string, points: string[]): Topic => ({ id, title, group, focus, points });

const TOPICS: Topic[] = [
  T("scalability", "Scalability", "Software", "Where does the first bottleneck appear as load grows 10x?", ["Vertical vs horizontal scaling", "Stateless services", "Identify the bottleneck by measurement", "Database as the usual limit"]),
  T("load-balancing", "Load balancing", "Software", "How is traffic spread and how are unhealthy nodes removed?", ["Round robin, least connections, hashing", "Health checks", "L4 vs L7", "Sticky sessions and why to avoid them"]),
  T("caching", "Caching", "Software", "What is cached, where, for how long, and how is it invalidated?", ["Cache-aside, write-through", "TTL and invalidation", "Stampede protection", "Cache hit-rate as a metric"]),
  T("sql-nosql", "SQL vs NoSQL", "Software", "What are the access patterns and consistency needs?", ["Relational integrity and joins", "Key-value/document for flexible or high-write data", "Indexes and query patterns", "Sharding and replication"]),
  T("queues", "Message queues", "Software", "Which work can be async, and what happens on failure?", ["Decoupling producer and consumer", "At-least-once delivery and idempotency", "Dead-letter queues", "Back-pressure"]),
  T("event-driven", "Event-driven architecture", "Software", "Which events exist and who owns their schema?", ["Events vs commands", "Ordering and replay", "Eventual consistency", "Schema versioning"]),
  T("consistency", "Consistency and availability", "Software", "What must never be stale, and what may be?", ["CAP trade-off in practice", "Strong vs eventual consistency", "Quorum reads/writes", "Conflict resolution"]),
  T("api-design", "API design", "Software", "Who are the clients and what are the contracts?", ["Resource modelling", "Pagination, filtering, versioning", "Idempotency keys", "Rate limiting and error format"]),
  T("object-storage", "Object storage", "Software", "How are large files uploaded, secured and served?", ["Pre-signed upload/download", "Metadata in DB, blob in storage", "Lifecycle and retention", "CDN in front for reads"]),
  T("websockets", "WebSockets and real-time", "Software", "Does the feature need push, or is polling enough?", ["Connection fan-out and state", "Reconnect and missed-message handling", "Scaling with pub/sub", "SSE and long polling alternatives"]),
  T("microservices", "Microservices", "Software", "Is there a real boundary that justifies a network hop?", ["Service boundaries by domain", "Cost: latency, deployment, debugging", "Distributed tracing", "Monolith-first as a valid answer"]),
  T("rag-scale", "Enterprise RAG at scale", "AI", "How do ingestion, retrieval and generation scale independently?", ["Ingestion pipeline and re-indexing", "Index sharding and filtering", "Re-ranking latency budget", "Citations and freshness"]),
  T("multi-tenant", "Multi-tenant AI", "AI", "How is one tenant's data and spend isolated from another's?", ["Tenant-scoped indexes or filters", "Per-tenant quotas and budgets", "Prompt/cache isolation", "Noisy-neighbour control"]),
  T("llm-gateway", "LLM gateway and model routing", "AI", "What central layer handles keys, limits, retries and routing?", ["Provider abstraction and fallback", "Route by task difficulty/cost", "Rate limiting and retries", "Audit logging"]),
  T("eval-guardrails", "Eval pipelines and guardrails", "AI", "How do you know a change made it better and kept it safe?", ["Golden datasets and regression runs", "LLM-as-judge limits", "Input/output filters, PII, injection", "Human review sampling"]),
  T("cost-observability", "Cost, latency and AI observability", "AI", "Where do tokens, time and money go per request?", ["Token and cost accounting", "Caching and batching", "Tracing prompts, retrieval, tool calls", "Quality drift monitoring"]),
];

const TEMPLATE = [
  "1. Clarify functional requirements (what the system does, top 3 use cases)",
  "2. Clarify non-functional requirements (scale, latency, availability, consistency, cost)",
  "3. Back-of-envelope estimates (users, requests/sec, storage, bandwidth)",
  "4. API and data model",
  "5. High-level design and data flow",
  "6. Deep dive on the riskiest component",
  "7. Bottlenecks, failure modes, trade-offs",
  "8. What you would measure and monitor",
];

const CHECK = ["Stated requirements before designing", "Gave numbers for scale", "Named at least two alternatives and why one was chosen", "Covered failure modes", "Covered monitoring"];

const DOCS_INIT: Record<string, string> = {};
const CHECKS_INIT: Record<string, boolean> = {};
const TEMPLATE_TEXT = (t: Topic) => `# ${t.title}\n\n## Requirements (functional)\n\n## Requirements (non-functional)\n\n## Estimates\n\n## API / data model\n\n## High-level design\n\n## Deep dive\n\n## Trade-offs and failure modes\n\n## Monitoring\n`;

export default function SystemDesign() {
  const [docs, setDocs] = useLocal<Record<string, string>>("sysdesign-docs", DOCS_INIT);
  const [checks, setChecks] = useLocal<Record<string, boolean>>("sysdesign-checks", CHECKS_INIT);
  const [sel, setSel] = useState(TOPICS[0].id);
  const t = TOPICS.find((x) => x.id === sel) ?? TOPICS[0];
  const text = docs[t.id] ?? "";

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">System Design</h1>
        <p className="text-sm text-muted">{TOPICS.length} topics. Start every answer with requirements, then design. Your design docs are saved in this browser.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <nav aria-label="Topics" className="space-y-1">
          {(["Software", "AI"] as const).map((g) => (
            <div key={g}>
              <H>{g} design</H>
              {TOPICS.filter((x) => x.group === g).map((x) => (
                <button key={x.id} onClick={() => setSel(x.id)} aria-current={x.id === sel}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[13px] ${x.id === sel ? "bg-panel2 text-fg" : "text-muted hover:bg-panel2 hover:text-fg"}`}>
                  {x.title}{(docs[x.id] ?? "").trim() && <span className="text-good" aria-label="has notes">●</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="space-y-4">
          <Card>
            <p className="font-mono text-xs text-muted">{t.group.toUpperCase()}</p>
            <h2 className="text-lg font-semibold">{t.title}</h2>
            <p className="mt-1 text-sm">Key question: {t.focus}</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-muted">{t.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            <Card><H>Requirements-first template</H><ol className="space-y-1 text-sm">{TEMPLATE.map((x) => <li key={x}>{x}</li>)}</ol></Card>
            <Card>
              <H>Self-check</H>
              <ul className="space-y-1">
                {CHECK.map((c) => {
                  const k = `${t.id}:${c}`;
                  return <li key={k}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!checks[k]} onChange={() => setChecks((p) => ({ ...p, [k]: !p[k] }))} />{c}</label></li>;
                })}
              </ul>
            </Card>
          </div>
          <Card>
            <div className="flex items-center justify-between">
              <H>My design doc</H>
              {!text.trim() && <button className="text-xs text-accent hover:underline" onClick={() => setDocs((d) => ({ ...d, [t.id]: TEMPLATE_TEXT(t) }))}>Insert template</button>}
            </div>
            <textarea aria-label={`Design doc for ${t.title}`} value={text} onChange={(e) => setDocs((d) => ({ ...d, [t.id]: e.target.value }))}
              className="h-72 w-full rounded-md border border-line bg-panel2 p-2 font-mono text-sm" placeholder="Write your design here. Saved automatically." />
          </Card>
        </div>
      </div>
    </div>
  );
}
