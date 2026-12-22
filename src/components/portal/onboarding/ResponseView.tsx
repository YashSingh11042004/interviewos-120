"use client";
import { FormRenderer } from "./FormRenderer";
import type { OnboardingItem } from "@/lib/hiring/types";

const HTTP_URL = /^https?:\/\/\S+$/i;

/** Read-only view of what a candidate submitted for one item. Used by both the candidate and the recruiter. */
export function ResponseView({ item }: { item: Pick<OnboardingItem, "id" | "kind" | "fields" | "response" | "submitted_at"> }) {
  if (!item.submitted_at) {
    return <p className="text-sm text-muted">Nothing submitted yet.</p>;
  }
  const r = item.response ?? {};

  if (item.kind === "form") {
    return <FormRenderer idPrefix={`resp-${item.id}`} fields={item.fields} values={r} disabled />;
  }
  if (item.kind === "document") {
    const url = typeof r.url === "string" ? r.url : "";
    if (!HTTP_URL.test(url)) return <p className="text-sm text-muted">No link provided.</p>;
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-accent underline">
        {url}
      </a>
    );
  }
  if (item.kind === "acknowledgement") {
    return <p className="text-sm">{r.acknowledged === true ? "Acknowledged" : "Not acknowledged"}</p>;
  }
  return <p className="text-sm">{r.done === true ? "Marked done" : "Not marked done"}</p>;
}
