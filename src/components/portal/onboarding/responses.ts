// Converts between an onboarding item's stored response and the editable values of the candidate's form.
import type { OnboardingItem } from "@/lib/hiring/types";

function asText(v: unknown): string {
  return v === undefined || v === null ? "" : String(v);
}

/** Editable values for an item, prefilled from the last saved response. */
export function initialValues(item: Pick<OnboardingItem, "kind" | "fields" | "response">): Record<string, unknown> {
  const r = item.response ?? {};
  if (item.kind === "form") {
    return Object.fromEntries(
      item.fields.map((f) => [f.key, f.type === "checkbox" ? r[f.key] === true : asText(r[f.key])]),
    );
  }
  return { url: asText(r.url), acknowledged: r.acknowledged === true };
}

/** The payload sent to submit_onboarding_item. Shapes follow docs/hiring-platform.md §6. */
export function buildResponse(
  item: Pick<OnboardingItem, "kind" | "fields">,
  values: Record<string, unknown>,
): Record<string, unknown> {
  switch (item.kind) {
    case "form":
      return Object.fromEntries(
        item.fields.map((f) => [f.key, f.type === "checkbox" ? values[f.key] === true : asText(values[f.key]).trim()]),
      );
    case "document":
      return { url: asText(values.url).trim() };
    case "acknowledgement":
      return { acknowledged: values.acknowledged === true };
    case "task":
      return { done: true };
  }
}
