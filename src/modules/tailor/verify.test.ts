import { describe, it, expect } from "vitest";
import { checkRewrite, checkSummary, groundedSkills, isGrounded, renderTailored } from "./verify";
import type { Patch } from "./tailor.types";

const RESUME = `Jane Doe — Backend Engineer
Experience
- Contributed to the payments service in Kotlin, reducing latency by 30%.
- Built REST APIs backed by PostgreSQL for 3 internal teams.
Skills: Kotlin, PostgreSQL, Docker`;

const SKILLS = ["Kotlin", "PostgreSQL", "Docker", "Kubernetes", "Java"];

describe("checkRewrite", () => {
  const orig = "Contributed to the payments service in Kotlin, reducing latency by 30%.";

  it("accepts a faithful rewording", () => {
    expect(
      checkRewrite(orig, "Improved payments service latency by 30% working in Kotlin.", RESUME, SKILLS).ok,
    ).toBe(true);
  });

  it("rejects invented numbers", () => {
    const r = checkRewrite(orig, "Cut latency by 45% on the Kotlin payments service.", RESUME, SKILLS);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/45/);
  });

  it("rejects ownership inflation (contributed -> led)", () => {
    const r = checkRewrite(orig, "Led the Kotlin payments service, reducing latency by 30%.", RESUME, SKILLS);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/led/i);
  });

  it("rejects skills that aren't anywhere in the resume", () => {
    const r = checkRewrite(orig, "Contributed to the Kotlin payments service on Kubernetes, reducing latency by 30%.", RESUME, SKILLS);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Kubernetes/);
  });

  it("allows a skill that appears elsewhere in the resume", () => {
    const r = checkRewrite(orig, "Contributed to the Kotlin payments service (Docker), reducing latency by 30%.", RESUME, SKILLS);
    expect(r.ok).toBe(true);
  });
});

describe("grounding and summary", () => {
  it("requires originals to be real resume text", () => {
    expect(isGrounded("Built REST APIs backed by PostgreSQL for 3 internal teams.", RESUME)).toBe(true);
    expect(isGrounded("Managed a team of 12 engineers.", RESUME)).toBe(false);
  });

  it("checks the summary for invented numbers and skills", () => {
    expect(checkSummary("Backend engineer working in Kotlin and PostgreSQL.", RESUME, SKILLS).ok).toBe(true);
    expect(checkSummary("Backend engineer with 8 years of Kotlin experience.", RESUME, SKILLS).ok).toBe(false);
    expect(checkSummary("Backend engineer experienced with Kubernetes at scale.", RESUME, SKILLS).ok).toBe(false);
  });

  it("keeps only highlighted skills present in the resume", () => {
    expect(groundedSkills(["Kotlin", "Kubernetes", "kotlin", "Docker"], RESUME)).toEqual(["Kotlin", "Docker"]);
  });
});

describe("renderTailored", () => {
  it("applies only accepted, verified changes", () => {
    const patches: Patch[] = [
      { id: "1", original: "Built REST APIs backed by PostgreSQL for 3 internal teams.", rewritten: "Designed PostgreSQL-backed REST APIs used by 3 internal teams.", requirement: "REST APIs", status: "changed", reason: "", accepted: true },
      { id: "2", original: "Contributed to the payments service in Kotlin, reducing latency by 30%.", rewritten: "X", requirement: "", status: "changed", reason: "", accepted: false },
    ];
    const out = renderTailored(RESUME, "Backend engineer.", ["Kotlin"], patches);
    expect(out).toContain("PROFESSIONAL SUMMARY\nBackend engineer.");
    expect(out).toContain("KEY SKILLS\nKotlin");
    expect(out).toContain("Designed PostgreSQL-backed REST APIs used by 3 internal teams.");
    expect(out).toContain("Contributed to the payments service in Kotlin");
  });
});
