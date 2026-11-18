import { describe, it, expect } from "vitest";
import { scoreMatch } from "./matching.service";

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
});
