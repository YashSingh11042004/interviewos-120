import { describe, expect, it } from "vitest";
import { explainMatch, normalizeEmail, normalizePhoneDigits, validateResumeFile, RESUME_MAX_BYTES } from "./domain";

describe("normalization", () => {
  it("lower-cases email and keeps phone digits only", () => {
    expect(normalizeEmail("  Asha.Verma@Example.COM ")).toBe("asha.verma@example.com");
    expect(normalizeEmail("   ")).toBeNull();
    expect(normalizePhoneDigits("+91 (98765) 43210")).toBe("919876543210");
    expect(normalizePhoneDigits("n/a")).toBeNull();
  });
});

describe("resume file rules", () => {
  it("accepts PDF and DOCX up to the size limit only", () => {
    expect(validateResumeFile({ type: "application/pdf", size: 1000 })).toBeNull();
    expect(validateResumeFile({ type: "application/msword", size: 1000 })).toMatch(/PDF or DOCX/);
    expect(validateResumeFile({ type: "application/pdf", size: 0 })).toMatch(/empty/);
    expect(validateResumeFile({ type: "application/pdf", size: RESUME_MAX_BYTES + 1 })).toMatch(/10 MB/);
  });
});

describe("explainMatch", () => {
  const candidate = {
    skills: ["node", "postgresql", "docker"],
    total_experience_years: 5,
    current_city: "Pune",
    preferred_locations: ["Bengaluru"],
    availability: "2_weeks",
  };
  it("lists matched and missing required skills with coverage", () => {
    const r = explainMatch(candidate, { skills: ["Node", "PostgreSQL", "Kubernetes"], min_years: 3, max_years: null, location: "pune" });
    expect(r.matchedSkills).toEqual(["node", "postgresql"]);
    expect(r.missingSkills).toEqual(["kubernetes"]);
    expect(r.skillCoverage).toBe(67);
    expect(r.experience).toBe("meets");
    expect(r.location).toBe("match");
    expect(r.availabilityNote).toBe("Within 2 weeks");
  });
  it("reports experience below or above the range, and unknown when not recorded", () => {
    expect(explainMatch(candidate, { skills: [], min_years: 8, max_years: null, location: null }).experience).toBe("below");
    expect(explainMatch(candidate, { skills: [], min_years: null, max_years: 2, location: null }).experience).toBe("above");
    expect(explainMatch({ ...candidate, total_experience_years: null }, { skills: [], min_years: 3, max_years: null, location: null }).experience).toBe("unknown");
  });
  it("gives no coverage when the job lists no skills, and never states a decision", () => {
    const r = explainMatch(candidate, { skills: [], min_years: null, max_years: null, location: null });
    expect(r.skillCoverage).toBeNull();
    expect(r.caveat).toMatch(/not a decision/);
  });
  it("marks location mismatch when no recorded place fits", () => {
    expect(explainMatch(candidate, { skills: [], min_years: null, max_years: null, location: "Mumbai" }).location).toBe("mismatch");
  });
});
