export const MILESTONES_KEY = "project-milestones";

export interface Project {
  id: string;
  name: string;
  phase: string;
  pitch: string;
  milestones: string[];
  features: string[];
  tech: string[];
  deliverables: { readme: string[]; architecture: string[]; apiDocs: string[]; tests: string[]; docker: string[]; deploy: string[]; demo: string[] };
  /** Templates only: fill every [placeholder] with a number you measured, and delete any bullet you did not build. */
  resumeTemplates: string[];
  interviewExplanation: string;
  tradeoffs: string[];
  limitations: string[];
}

const common = (extra: Partial<Project["deliverables"]> = {}): Project["deliverables"] => ({
  readme: ["One-paragraph problem statement", "Architecture diagram embedded", "Quickstart that works from a clean clone in under 5 commands", "Honest 'Limitations' section"],
  architecture: ["Component diagram with data flow", "Why each store/queue/model was chosen", "Failure modes and what happens on each"],
  apiDocs: ["OpenAPI served at /docs", "Example request/response for every endpoint", "Error format documented"],
  tests: ["Unit tests for pure logic", "API tests with a test database", "At least one end-to-end happy-path test", "CI runs tests on every push"],
  docker: ["Dockerfile builds with pinned base image", "docker compose up starts every dependency", "Non-root user, .dockerignore present"],
  deploy: ["Deployed on a free tier you can actually reach, or documented as local-only", "Environment variables documented, no secrets in repo"],
  demo: ["2-3 minute screen recording or scripted live demo", "Seed data script so the demo is repeatable", "Know the one failure you will show and explain"],
  ...extra,
});

export const PROJECTS: Project[] = [
  {
    id: "doc-intel",
    name: "Enterprise Document Intelligence",
    phase: "Phase 3 (days 41-60)",
    pitch: "Ingest PDFs and scans, extract text and structured fields, store them with provenance, and expose search and review through an API.",
    milestones: [
      "Repo created with README stub, license, lint and test tooling configured",
      "Upload endpoint accepts PDF/image, validates type and size, stores the original",
      "Text extraction for digital PDFs implemented and tested on 5 sample files",
      "OCR path for scanned pages implemented using an open-source engine",
      "Structured field extraction (e.g. invoice number, date, total) with a documented schema",
      "Pydantic validation of extracted output; invalid results flagged, not silently stored",
      "PostgreSQL schema for documents, pages, extractions, with migrations",
      "Background processing so uploads do not block the request",
      "Human review endpoint to correct a field and record who changed it",
      "Evaluation script: field-level accuracy on a labelled sample you created",
      "Dockerfile and compose file; runs from a clean clone",
      "README, architecture diagram, API docs and demo script finished",
    ],
    features: ["Multi-format ingestion", "Extraction with confidence and source page", "Review and correction trail", "Search over extracted fields", "Accuracy report against a labelled set"],
    tech: ["Python, FastAPI, Pydantic", "PostgreSQL with migrations", "Open-source OCR and PDF text libraries", "A background job mechanism (e.g. task queue or worker process)", "pytest, Docker"],
    deliverables: common(),
    resumeTemplates: [
      "Built a document-ingestion service in [language/framework] that extracts [N] fields from [document types] and stores them with source-page provenance.",
      "Measured field-level extraction accuracy of [X%] on [N] hand-labelled documents; documented the [top failure category] error cases.",
      "Added a human-review workflow with an audit trail of [what is recorded] for corrected fields.",
      "Containerised the service with Docker Compose and added [N] automated tests run in [CI tool].",
    ],
    interviewExplanation:
      "Start with the problem: documents arrive in inconsistent formats and the business needs trustworthy structured data. Walk the pipeline: validate and store the original, extract text (OCR only when needed), extract fields, validate against a schema, persist with provenance, and route low-confidence results to human review. Close with how you measured accuracy and what you would change.",
    tradeoffs: [
      "OCR accuracy vs speed and cost: open-source OCR is free but weaker on poor scans.",
      "Rules/regex extraction is predictable; model-based extraction generalises better but needs evaluation.",
      "Synchronous processing is simpler; background workers add infrastructure but keep the API responsive.",
      "Storing originals plus extractions costs space but enables reprocessing.",
    ],
    limitations: ["Accuracy depends on scan quality and your sample set size", "Layouts you did not test will fail", "Single-node deployment; no horizontal scaling unless you build it"],
  },
  {
    id: "rag",
    name: "Production Enterprise RAG",
    phase: "Phase 3 (days 41-60)",
    pitch: "A retrieval-augmented question-answering service with citations, access control, evaluation and observability.",
    milestones: [
      "Corpus chosen (public or self-authored) and document loader written",
      "Chunking strategy implemented with tests; chunk size and overlap documented",
      "Embeddings generated and stored in a vector index (self-hosted or local)",
      "Retrieval endpoint returning top-k chunks with scores and sources",
      "Hybrid or re-ranked retrieval compared against plain vector search",
      "Answer generation with mandatory citations and a refuse-when-unsupported path",
      "Per-user or per-tenant metadata filter enforced at query time and tested",
      "Evaluation set of at least 30 question/answer pairs with retrieval hit-rate metric",
      "Request tracing: log query, retrieved ids, latency, token usage",
      "Prompt-injection and PII handling tests documented",
      "Caching or batching change with before/after latency measured",
      "Docker, README, architecture diagram, API docs and demo finished",
    ],
    features: ["Cited answers", "Tenant-scoped retrieval", "Eval harness with metrics", "Latency and cost logging", "Graceful 'I don't know' behaviour"],
    tech: ["Python, FastAPI", "A vector store you can run locally (e.g. Qdrant or pgvector)", "An embedding and a generation model of your choice (local or hosted; record which)", "pytest, Docker"],
    deliverables: common({ tests: ["Retrieval tests with fixed fixtures", "Access-control test: tenant A never sees tenant B chunks", "Eval script runnable in one command", "CI on every push"] }),
    resumeTemplates: [
      "Designed and built a RAG service over [corpus] with [vector store], returning answers with source citations.",
      "Evaluated retrieval on [N] questions: hit-rate@[k] of [X%]; compared [approach A] vs [approach B] and kept the better one.",
      "Enforced tenant-level filtering at retrieval time and verified it with [N] automated isolation tests.",
      "Reduced p95 latency from [A ms] to [B ms] on [test setup] by [change you actually made].",
    ],
    interviewExplanation:
      "Explain RAG as: chunk, embed, retrieve, ground the answer, cite. Then spend most of the time on what makes it production-grade: evaluation (how you know retrieval works), access control at retrieval, handling unsupported questions, and observability. Be ready to say what your eval set does not cover.",
    tradeoffs: [
      "Chunk size: small chunks are precise but lose context; large chunks dilute relevance.",
      "Re-ranking improves quality but adds latency and cost.",
      "Hosted models are easy but send data out; local models keep data private but need hardware.",
      "Caching answers cuts cost but risks stale or cross-tenant leakage if keyed wrongly.",
    ],
    limitations: ["Eval set is small and self-authored", "Not load-tested beyond your own machine unless you did it", "Quality bound by the chosen model and corpus"],
  },
  {
    id: "agentic",
    name: "Agentic AI Automation Platform",
    phase: "Phase 4 (days 61-80)",
    pitch: "An agent workflow runner with tool use, human approval for risky actions, full audit logging, evaluation and deployment.",
    milestones: [
      "Define 3 concrete automation tasks and their success criteria",
      "Tool interface with typed inputs/outputs and a registry",
      "Agent loop with step limit, timeout and clear stop conditions",
      "Tool-call validation: reject malformed or unauthorised calls",
      "Approval gate: risky tools pause and wait for a human decision",
      "Persistent run state so a run can be resumed after restart",
      "Structured audit log for every model call and tool call",
      "Retry and failure handling with idempotency for side-effecting tools",
      "Evaluation harness: scripted scenarios with pass/fail and cost per run",
      "Guardrails tested against prompt injection in tool outputs",
      "Simple UI or CLI to start runs and approve actions",
      "Docker, README, architecture diagram, API docs and demo finished",
    ],
    features: ["Tool registry", "Human-in-the-loop approvals", "Resumable runs", "Audit trail", "Scenario-based evaluation"],
    tech: ["Python, FastAPI", "PostgreSQL or SQLite for run state", "A model API or local model (record which)", "pytest, Docker"],
    deliverables: common({ tests: ["Tool validation tests", "Approval-gate test: risky tool never runs unapproved", "Replay test from stored run state", "Scenario eval runnable in one command"] }),
    resumeTemplates: [
      "Built an agent workflow platform in [stack] with [N] typed tools and a human-approval gate for [risky action types].",
      "Implemented resumable runs and a structured audit log capturing [what is logged] for every model and tool call.",
      "Wrote [N] scenario tests; the agent completes [X of N] within [step limit] at an average of [cost/tokens] per run.",
      "Mitigated prompt injection from tool output by [technique you implemented], verified with [N] adversarial cases.",
    ],
    interviewExplanation:
      "Frame an agent as a loop around a model with tools, then emphasise control: bounded steps, validated tool calls, approvals for side effects, persisted state and audit logs. Describe one failure you observed during evaluation and how you fixed it.",
    tradeoffs: [
      "Autonomy vs safety: more approvals reduce risk but slow the workflow.",
      "Single agent is simpler to debug than multi-agent orchestration.",
      "Persisting every step costs storage but enables replay and audit.",
      "Strict tool schemas reduce flexibility but catch bad calls early.",
    ],
    limitations: ["Agent behaviour is non-deterministic; pass rates vary per run", "Evaluated on scenarios you wrote", "No claim of production scale unless load-tested"],
  },
];

export const TOTAL_MILESTONES = PROJECTS.reduce((n, p) => n + p.milestones.length, 0);
export const milestoneId = (projectId: string, i: number) => `${projectId}:${i}`;
