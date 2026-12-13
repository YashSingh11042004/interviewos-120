import type { RevisionItem } from "./engine/spaced-repetition";
import type { Job } from "./jobs/types";

export const REMINDERS_KEY = "reminders";
export interface ReminderSettings { enabled: boolean; studyTime: string; revision: boolean; followUp: boolean }
export const REMINDERS_INIT: ReminderSettings = { enabled: false, studyTime: "19:00", revision: true, followUp: true };

export interface DueItem { id: string; kind: "study" | "revision" | "followUp"; text: string; href: string }

const ACTIVE_STATUSES = new Set(["Wishlist", "Applied", "Screening", "Interview"]);

export function computeDue(s: ReminderSettings, revisions: Record<string, RevisionItem>, jobs: Job[], todayISO: string, hhmm: string, studyDone: boolean): DueItem[] {
  const out: DueItem[] = [];
  if (s.enabled && !studyDone && hhmm >= s.studyTime) out.push({ id: "study", kind: "study", text: `Study time (${s.studyTime}): today's mission is waiting.`, href: "/today" });
  if (s.revision) {
    const n = Object.values(revisions).filter((r) => r.nextDue <= todayISO).length;
    if (n > 0) out.push({ id: "revision", kind: "revision", text: `${n} revision item${n === 1 ? "" : "s"} due.`, href: "/revision" });
  }
  if (s.followUp && Array.isArray(jobs)) {
    jobs.filter((j) => j.followUp && j.followUp <= todayISO && ACTIVE_STATUSES.has(j.status)).forEach((j) =>
      out.push({ id: `fu-${j.id}`, kind: "followUp", text: `Follow up with ${j.company || "company"} (${j.title || "role"}), due ${j.followUp}.`, href: "/jobs" }));
  }
  return out;
}

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;

export async function requestPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  return Notification.requestPermission();
}

const FIRED = "interviewos-reminders-fired"; // intentionally not in the interviewos120: sync namespace
export function shouldFire(id: string, todayISO: string): boolean {
  try {
    const m = JSON.parse(localStorage.getItem(FIRED) ?? "{}") as Record<string, string>;
    if (m[id] === todayISO) return false;
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(m)) if (v === todayISO) next[k] = v;
    next[id] = todayISO;
    localStorage.setItem(FIRED, JSON.stringify(next));
    return true;
  } catch { return false; }
}

export function notify(text: string) {
  if (notificationsSupported() && Notification.permission === "granted") new Notification("InterviewOS 120", { body: text });
}
