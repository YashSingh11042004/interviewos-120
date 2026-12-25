// Display helpers for marketplace pages.
import { formatINR } from "@/lib/hiring/domain";
import type { Requirement } from "./api";

export function bonusSummary(r: Pick<Requirement, "bonus_type" | "bonus_fixed_inr" | "bonus_percent">): string {
  if (r.bonus_type === "fixed") return `${formatINR(r.bonus_fixed_inr ?? 0)} fixed`;
  return `${r.bonus_percent ?? 0}% of agreed annual CTC`;
}
