import { describe, expect, it } from "vitest";
import {
  allowedNextStages,
  canPayIncentive,
  canTransition,
  formatLPA,
  incentiveTotals,
  isTerminal,
  nextIncentiveStatus,
  normalizeSkills,
  onboardingProgress,
  skillMatchPct,
  validateFieldDefinitions,
  validateItemResponse,
  validateField,
} from "./domain";
import { candidateProfileSchema, openingSchema, registerSchema, templateSchema } from "./schemas";
import type { OnboardingField } from "./types";

describe("pipeline transitions (mirror of SQL move_submission)", () => {
  it("recruiters can walk the happy path", () => {
    expect(canTransition("submitted", "screening", "recruiter")).toBe(true);
    expect(canTransition("screening", "interview", "recruiter")).toBe(true);
    expect(canTransition("interview", "selected", "recruiter")).toBe(true);
    expect(canTransition("selected", "joined", "recruiter")).toBe(true);
  });

  it("candidates can only withdraw", () => {
    expect(allowedNextStages("submitted", "candidate")).toEqual(["withdrawn"]);
    expect(allowedNextStages("interview", "candidate")).toEqual(["withdrawn"]);
    expect(canTransition("screening", "interview", "candidate")).toBe(false);
  });

  it("rejects skipping stages and moving backwards", () => {
    expect(canTransition("submitted", "joined", "recruiter")).toBe(false);
    expect(canTransition("selected", "screening", "recruiter")).toBe(false);
    expect(canTransition("interview", "screening", "recruiter")).toBe(false);
  });

  it("terminal stages have no exits", () => {
    for (const s of ["joined", "rejected", "withdrawn"] as const) {
      expect(isTerminal(s)).toBe(true);
      expect(allowedNextStages(s, "recruiter")).toEqual([]);
      expect(allowedNextStages(s, "candidate")).toEqual([]);
    }
  });

  it("recruiters can reject from any active stage", () => {
    for (const s of ["submitted", "screening", "interview", "selected"] as const) {
      expect(canTransition(s, "rejected", "recruiter")).toBe(true);
    }
  });
});

describe("incentive lifecycle", () => {
  it("pending -> payable -> approved -> paid", () => {
    expect(nextIncentiveStatus("pending", "make_payable")).toBe("payable");
    expect(nextIncentiveStatus("payable", "approve")).toBe("approved");
    expect(nextIncentiveStatus("approved", "pay")).toBe("paid");
  });

  it("cannot skip steps or pay without a reference", () => {
    expect(nextIncentiveStatus("pending", "approve")).toBeNull();
    expect(nextIncentiveStatus("payable", "pay")).toBeNull();
    expect(canPayIncentive("approved", "")).toBe(false);
    expect(canPayIncentive("approved", "   ")).toBe(false);
    expect(canPayIncentive("approved", "UTR123")).toBe(true);
  });

  it("paid and void are final", () => {
    expect(nextIncentiveStatus("paid", "void")).toBeNull();
    expect(nextIncentiveStatus("void", "approve")).toBeNull();
    expect(nextIncentiveStatus("approved", "void")).toBe("void");
  });

  it("totals bucket amounts by status", () => {
    const t = incentiveTotals([
      { status: "pending", amount_inr: 1000 },
      { status: "payable", amount_inr: 2000 },
      { status: "approved", amount_inr: 3000 },
      { status: "paid", amount_inr: 4000 },
      { status: "void", amount_inr: 5000 },
    ]);
    expect(t).toEqual({ pending: 1000, payable: 2000, approved: 3000, paid: 4000 });
  });
});

describe("onboarding progress", () => {
  it("empty checklist is complete", () => {
    const p = onboardingProgress([]);
    expect(p.complete).toBe(true);
    expect(p.percent).toBe(100);
  });

  it("optional items do not block completion", () => {
    const p = onboardingProgress([
      { required: true, status: "approved" },
      { required: false, status: "pending" },
    ]);
    expect(p.complete).toBe(true);
    expect(p.percent).toBe(50);
  });

  it("a single unapproved required item blocks completion", () => {
    const p = onboardingProgress([
      { required: true, status: "approved" },
      { required: true, status: "submitted" },
    ]);
    expect(p.complete).toBe(false);
    expect(p.submitted).toBe(1);
  });
});

describe("field validation (mirror of SQL required checks + type checks)", () => {
  const text: OnboardingField = { key: "name", label: "Name", type: "text", required: true };
  const opt: OnboardingField = { key: "nick", label: "Nickname", type: "text", required: false };

  it("required text must be non-blank", () => {
    expect(validateField(text, "  ")).toBe("Name is required");
    expect(validateField(text, "Asha")).toBeNull();
    expect(validateField(opt, undefined)).toBeNull();
  });

  it("checkbox must be true when required", () => {
    const cb: OnboardingField = { key: "agree", label: "Agree", type: "checkbox", required: true };
    expect(validateField(cb, false)).toBe("Agree must be confirmed");
    expect(validateField(cb, true)).toBeNull();
  });

  it("number, date, url and select are checked", () => {
    expect(validateField({ key: "n", label: "N", type: "number", required: true }, "abc")).toBe("N must be a number");
    expect(validateField({ key: "d", label: "D", type: "date", required: true }, "2026-13-40")).toBe("D must be a valid date");
    expect(validateField({ key: "d", label: "D", type: "date", required: true }, "2026-02-14")).toBeNull();
    expect(validateField({ key: "u", label: "U", type: "url", required: true }, "ftp://x")).toBe("U must be an http(s) link");
    const sel: OnboardingField = { key: "s", label: "S", type: "select", required: true, options: ["A+", "B+"] };
    expect(validateField(sel, "O-")).toBe("S must be one of the listed options");
    expect(validateField(sel, "A+")).toBeNull();
  });

  it("validateItemResponse: form reports each bad key", () => {
    const item = {
      kind: "form" as const,
      fields: [text, { key: "age", label: "Age", type: "number" as const, required: true }],
    };
    expect(validateItemResponse(item, { name: "", age: "x" })).toEqual({
      name: "Name is required",
      age: "Age must be a number",
    });
    expect(validateItemResponse(item, { name: "Asha", age: "30" })).toEqual({});
  });

  it("validateItemResponse: document needs an http(s) link", () => {
    expect(validateItemResponse({ kind: "document", fields: [] }, { url: "drive.google.com/x" })._item).toBeTruthy();
    expect(validateItemResponse({ kind: "document", fields: [] }, { url: "https://drive.google.com/x" })).toEqual({});
  });

  it("validateItemResponse: acknowledgement must be true, task needs nothing", () => {
    expect(validateItemResponse({ kind: "acknowledgement", fields: [] }, {})._item).toBeTruthy();
    expect(validateItemResponse({ kind: "acknowledgement", fields: [] }, { acknowledged: true })).toEqual({});
    expect(validateItemResponse({ kind: "task", fields: [] }, {})).toEqual({});
  });

  it("template field definitions: keys are snake_case and unique; select needs options", () => {
    const errs = validateFieldDefinitions([
      { key: "bank_name", label: "Bank", type: "text", required: true },
      { key: "Bank Name", label: "Bank 2", type: "text", required: true },
      { key: "bank_name", label: "Bank 3", type: "text", required: true },
      { key: "grade", label: "Grade", type: "select", required: true, options: [] },
    ]);
    expect(errs[0]).toBeUndefined();
    expect(errs[1]).toMatch(/lower_snake_case/);
    expect(errs[2]).toMatch(/unique/);
    expect(errs[3]).toMatch(/at least one option/);
  });
});

describe("skills and match score", () => {
  it("normalizes case, whitespace and duplicates", () => {
    expect(normalizeSkills(" React, node.js,  React ,SQL\nSQL ")).toEqual(["react", "node.js", "sql"]);
  });

  it("match percent is hits over opening skills", () => {
    expect(skillMatchPct(["React", "Python"], ["react", "python", "aws", "sql"])).toBe(50);
    expect(skillMatchPct([], ["react"])).toBe(0);
    expect(skillMatchPct(["react"], [])).toBeNull();
  });
});

describe("formatting", () => {
  it("formats LPA ranges and missing values", () => {
    expect(formatLPA(10, 18)).toBe("10–18 LPA");
    expect(formatLPA(12, null)).toBe("12 LPA");
    expect(formatLPA(null, null)).toBe("Not disclosed");
  });
});

describe("zod schemas", () => {
  it("candidate profile: empty strings become null, skills normalised, bad links rejected", () => {
    const ok = candidateProfileSchema.parse({
      headline: "  ",
      summary: "",
      location: "Pune",
      years_experience: "3.5",
      expected_ctc_lpa: "",
      skills: "Go, Kafka, go",
      resume_url: "",
      linkedin_url: "https://linkedin.com/in/x",
      github_url: "",
      contact_email: "",
      open_to_work: true,
      discoverable: false,
    });
    expect(ok.headline).toBeNull();
    expect(ok.expected_ctc_lpa).toBeNull();
    expect(ok.years_experience).toBe(3.5);
    expect(ok.skills).toEqual(["go", "kafka"]);
    expect(ok.contact_email).toBeNull();
    expect(() => candidateProfileSchema.parse({ ...ok, resume_url: "ftp://x" })).toThrow();
  });

  it("opening: max experience and salary must not be below minimum", () => {
    const base = {
      title: "Backend Engineer",
      description: "",
      location: "",
      employment_type: "full_time",
      work_mode: "remote",
      min_years: "5",
      max_years: "3",
      salary_min_lpa: "",
      salary_max_lpa: "",
      skills: "",
      referral_bonus_inr: "5000",
      openings_count: "1",
      status: "draft",
    };
    expect(openingSchema.safeParse(base).success).toBe(false);
    expect(openingSchema.safeParse({ ...base, max_years: "8" }).success).toBe(true);
    expect(openingSchema.safeParse({ ...base, max_years: "8", referral_bonus_inr: "12.5" }).success).toBe(false);
  });

  it("register: HR needs company name or an 8-char invite code", () => {
    const hr = { role: "hr", full_name: "Riya Shah", email: "riya@example.com", password: "longpassword", company_name: "", invite_code: "" };
    expect(registerSchema.safeParse(hr).success).toBe(false);
    expect(registerSchema.safeParse({ ...hr, company_name: "Acme Labs" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...hr, invite_code: "ABCD1234" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...hr, invite_code: "xyz" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...hr, role: "candidate", company_name: "" }).success).toBe(true);
  });

  it("template: keys and select options are checked at the schema level too", () => {
    const parsed = templateSchema.safeParse({
      name: "Standard",
      is_default: true,
      items: [
        { kind: "form", title: "Bank details", description: "", required: true, due_days: "7", fields: [{ key: "ifsc", label: "IFSC", type: "text", required: true, options: ["x"] }] },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items[0].due_days).toBe(7);
      expect(parsed.data.items[0].fields[0].options).toBeUndefined();
    }
  });
});
