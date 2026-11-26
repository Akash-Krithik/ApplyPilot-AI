import { describe, it, expect } from "vitest";
import { scoreMatch, meetsSkillThreshold, scoreGroups, matchPreferred } from "./matching.logic";

describe("scoreMatch", () => {
  it("scores a full match as 100 and meets the threshold", () => {
    const r = scoreMatch(["TypeScript", "React", "Node"], ["typescript", "react", "node"], 40);
    expect(r.score).toBe(100);
    expect(r.meetsThreshold).toBe(true);
    expect(r.missingSkills).toEqual([]);
  });

  it("normalizes punctuation and case when comparing", () => {
    const r = scoreMatch(["Node.js", "C++"], ["nodejs", "c++"], 40);
    expect(r.score).toBe(100);
  });

  it("computes a partial score and gates below the 40% threshold", () => {
    const r = scoreMatch(["python"], ["python", "django", "postgres", "aws", "docker"], 40);
    expect(r.score).toBe(20); // 1 of 5
    expect(r.meetsThreshold).toBe(false);
    expect(r.matchedSkills).toEqual(["python"]);
    expect(r.missingSkills).toEqual(["django", "postgres", "aws", "docker"]);
  });

  it("passes exactly at the threshold boundary", () => {
    const r = scoreMatch(["a", "b"], ["a", "b", "c", "d", "e"], 40);
    expect(r.score).toBe(40);
    expect(r.meetsThreshold).toBe(true);
  });

  it("handles an empty required-skill list safely", () => {
    const r = scoreMatch(["a"], [], 40);
    expect(r.score).toBe(0);
    expect(r.meetsThreshold).toBe(false);
  });

  it("does not let rounding push 39.6% over the 40% gate", () => {
    // 19 of 48 = 39.58% -> displays as 40 but must FAIL the gate.
    const required = Array.from({ length: 48 }, (_, i) => `skill${i}`);
    const have = required.slice(0, 19);
    const r = scoreMatch(have, required, 40);
    expect(r.score).toBe(40); // display value
    expect(r.matchedCount).toBe(19);
    expect(r.requiredCount).toBe(48);
    expect(r.meetsThreshold).toBe(false);
  });

  it("counts duplicate required skills once", () => {
    // Without de-dup this would be 2/4 = 50%; really it's 1/3 = 33%.
    const r = scoreMatch(["Node.js"], ["Node.js", "nodejs", "python", "go"], 40);
    expect(r.requiredCount).toBe(3);
    expect(r.matchedCount).toBe(1);
    expect(r.meetsThreshold).toBe(false);
  });

  it("ignores blank required skills", () => {
    const r = scoreMatch(["a", "b"], ["a", "b", "", "  ", "c", "d", "e"], 40);
    expect(r.requiredCount).toBe(5);
    expect(r.meetsThreshold).toBe(true);
  });
});

describe("meetsSkillThreshold", () => {
  it("uses exact integer comparison at the boundary", () => {
    expect(meetsSkillThreshold(2, 5, 40)).toBe(true); // exactly 40%
    expect(meetsSkillThreshold(19, 48, 40)).toBe(false); // 39.58%
    expect(meetsSkillThreshold(20, 48, 40)).toBe(true); // 41.67%
    expect(meetsSkillThreshold(0, 0, 40)).toBe(false);
  });
});

describe("scoreGroups", () => {
  const g = (label: string, ...anyOf: string[]) => ({ label, anyOf: anyOf.length ? anyOf : [label] });

  it("treats 'Java or Kotlin' as one requirement satisfied by either", () => {
    const r = scoreGroups(["Kotlin"], [g("Java or Kotlin", "Java", "Kotlin"), g("SQL")], 40);
    expect(r.requiredCount).toBe(2);
    expect(r.matchedCount).toBe(1);
    expect(r.meetsThreshold).toBe(true); // 1/2 = 50%
  });

  it("resolves aliases (Postgres satisfies PostgreSQL, k8s satisfies Kubernetes)", () => {
    const r = scoreGroups(["postgres", "K8s"], [g("PostgreSQL"), g("Kubernetes")], 40);
    expect(r.matchedCount).toBe(2);
  });

  it("merges duplicate groups and ignores empty ones", () => {
    const r = scoreGroups([], [g("Node.js"), g("node"), g("NodeJS"), { label: "x", anyOf: [""] }], 40);
    expect(r.requiredCount).toBe(1);
  });

  it("reports how many more groups are needed to pass", () => {
    // 10 groups, 40% => need 4; have 2 => 2 more needed.
    const groups = Array.from({ length: 10 }, (_, i) => g(`s${i}`));
    const r = scoreGroups(["s0", "s1"], groups, 40);
    expect(r.meetsThreshold).toBe(false);
    expect(r.groupsNeededToPass).toBe(2);
  });

  it("fails safe when there are no requirements", () => {
    const r = scoreGroups(["a"], [], 40);
    expect(r.meetsThreshold).toBe(false);
    expect(r.groupsNeededToPass).toBe(0);
  });
});

describe("matchPreferred", () => {
  it("splits nice-to-haves into have / missing with aliases", () => {
    expect(matchPreferred(["golang"], ["Go", "Rust"])).toEqual({ matched: ["Go"], missing: ["Rust"] });
  });
});
