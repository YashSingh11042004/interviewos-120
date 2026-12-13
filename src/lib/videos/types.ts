export type VideoStatus = "not-started" | "in-progress" | "completed";
export const TOPICS = ["python", "sql", "backend", "ai", "agentic", "dsa", "other"] as const;
export interface Video {
  id: string; // YouTube video id
  title: string;
  topic: string;
  duration: string;
  reason: string;
  status: VideoStatus;
  notes: string;
  bookmarked: boolean;
}
export const OFFICIAL_RESOURCES: { title: string; url: string; group: string }[] = [
  { group: "Python", title: "Python documentation", url: "https://docs.python.org/3/" },
  { group: "Backend", title: "FastAPI documentation", url: "https://fastapi.tiangolo.com/" },
  { group: "Backend", title: "Docker documentation", url: "https://docs.docker.com/" },
  { group: "SQL", title: "PostgreSQL documentation", url: "https://www.postgresql.org/docs/" },
  { group: "AI", title: "Hugging Face Agents Course", url: "https://huggingface.co/learn/agents-course" },
  { group: "Agentic", title: "LangChain documentation", url: "https://docs.langchain.com/" },
  { group: "Agentic", title: "LangGraph documentation", url: "https://langchain-ai.github.io/langgraph/" },
  { group: "Agentic", title: "Model Context Protocol", url: "https://modelcontextprotocol.io/" },
  { group: "Cloud", title: "AWS documentation", url: "https://docs.aws.amazon.com/" },
];
