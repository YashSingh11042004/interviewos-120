import { describe, expect, it } from "vitest";
import {
  bonusAmountInr, canDisputeBonus, canRecruiterWithdraw, canSaveProposal, canSubmitCandidate, candidateKey,
  companyNextStages, meetingActionsFor, meetingResponder, milestonesMatchPrice, nextBonusAction,
  projectDisplayStage, validateReviewScores, MAX_PROPOSAL_REVISIONS,
} from "./domain";

describe("recruiter pipeline", () => {
  it("allows only the forward company moves and no shortcuts", () => {
    expect(companyNextStages("submitted")).toEqual(["shortlisted", "rejected"]);
    expect(companyNextStages("interview")).toEqual(["selected", "rejected"]);
    expect(companyNextStages("submitted")).not.toContain("joined");
    expect(companyNextStages("joined")).toEqual([]);
  });

  it("lets a recruiter withdraw only while the submission is still open", () => {
    expect(canRecruiterWithdraw("interview")).toBe(true);
    expect(canRecruiterWithdraw("joined")).toBe(false);
    expect(canRecruiterWithdraw("rejected")).toBe(false);
  });
});

describe("bonus rules", () => {
  it("computes a percentage bonus from the agreed CTC, and a fixed bonus directly", () => {
    expect(bonusAmountInr({ type: "percentage", percent: 8 }, 20)).toBe(160000);
    expect(bonusAmountInr({ type: "percentage", percent: 8 }, null)).toBe(0);
    expect(bonusAmountInr({ type: "fixed", fixedInr: 50000 }, null)).toBe(50000);
  });

  it("moves eligible to approved to paid through the owner only", () => {
    expect(nextBonusAction("pending")).toBeNull();
    expect(nextBonusAction("eligible")).toBe("approve");
    expect(nextBonusAction("approved")).toBe("pay");
    expect(nextBonusAction("paid")).toBeNull();
  });

  it("allows disputes only while the bonus is still open", () => {
    expect(canDisputeBonus("eligible")).toBe(true);
    expect(canDisputeBonus("paid")).toBe(false);
    expect(canDisputeBonus("void")).toBe(false);
  });
});

describe("candidate consent and duplicates", () => {
  it("requires granted consent and an email before submission", () => {
    expect(canSubmitCandidate("pending", "a@b.co")).toMatch(/not consented/);
    expect(canSubmitCandidate("granted", null)).toMatch(/email/);
    expect(canSubmitCandidate("granted", "a@b.co")).toBeNull();
  });

  it("normalizes the duplicate key so the same email matches across recruiters", () => {
    expect(candidateKey("  Asha@Example.COM ")).toBe(candidateKey("asha@example.com"));
  });
});

describe("project and proposal rules", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const future = "2026-06-10T00:00:00Z";
  const past = "2026-05-01T00:00:00Z";

  it("keeps proposals editable only while published and before the deadline", () => {
    expect(canSaveProposal({ projectStatus: "published", proposalStatus: "draft", deadlineIso: future, revision: 0, now }).ok).toBe(true);
    expect(canSaveProposal({ projectStatus: "published", proposalStatus: "submitted", deadlineIso: past, revision: 1, now }).ok).toBe(false);
    expect(canSaveProposal({ projectStatus: "awarded", proposalStatus: "awarded", deadlineIso: future, revision: 1, now }).ok).toBe(false);
    expect(canSaveProposal({ projectStatus: "published", proposalStatus: "submitted", deadlineIso: future, revision: MAX_PROPOSAL_REVISIONS, now }).ok).toBe(false);
  });

  it("requires milestone amounts to add up to the price", () => {
    expect(milestonesMatchPrice(500000, [{ amount: 200000 }, { amount: 300000 }])).toBe(true);
    expect(milestonesMatchPrice(500000, [{ amount: 200000 }])).toBe(false);
    expect(milestonesMatchPrice(500000, [])).toBe(true);
  });

  it("derives the client-facing stage from data", () => {
    expect(projectDisplayStage({ status: "published", proposals: 0, shortlisted: 0, scheduledMeetings: 0, pendingRevisionRequests: 0 })).toBe("Receiving proposals");
    expect(projectDisplayStage({ status: "published", proposals: 3, shortlisted: 1, scheduledMeetings: 1, pendingRevisionRequests: 0 })).toBe("Meeting");
    expect(projectDisplayStage({ status: "awarded", proposals: 3, shortlisted: 1, scheduledMeetings: 0, pendingRevisionRequests: 0 })).toBe("Awarded (offer pending)");
  });
});

describe("meetings and reviews", () => {
  const at = new Date("2026-06-10T10:00:00Z");
  const now = new Date("2026-06-01T00:00:00Z");

  it("makes the other side respond to a request or proposal", () => {
    expect(meetingResponder("requested", "client")).toBe("company");
    expect(meetingResponder("proposed", "company")).toBe("client");
    expect(meetingResponder("scheduled", "client")).toBeNull();
    expect(meetingActionsFor("requested", "company", "client", at, now)).toEqual(["accept", "propose", "decline"]);
    expect(meetingActionsFor("requested", "client", "client", at, now)).toEqual([]);
  });

  it("offers completion only after the meeting time", () => {
    expect(meetingActionsFor("scheduled", "client", "client", at, now)).toEqual(["cancel"]);
    expect(meetingActionsFor("scheduled", "client", "client", at, new Date("2026-06-11T00:00:00Z"))).toEqual(["complete", "cancel"]);
  });

  it("validates review dimensions by side", () => {
    const client = { quality: 5, communication: 4, technical: 5, timeliness: 4, professionalism: 5 };
    expect(validateReviewScores("client", client, 5)).toBeNull();
    expect(validateReviewScores("client", { ...client, quality: 6 }, 5)).toMatch(/quality/);
    expect(validateReviewScores("company", client, 5)).toMatch(/clarity/);
    expect(validateReviewScores("client", client, 0)).toMatch(/Overall/);
  });
});
