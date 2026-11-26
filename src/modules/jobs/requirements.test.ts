import { describe, it, expect, vi } from "vitest";

// requirements.ts pulls in env/db via the AI adapter; stub those for pure tests.
vi.mock("@/lib/ai/anthropic", () => ({ generateStructured: vi.fn(), modelForTier: () => "x" }));
vi.mock("@/lib/env", () => ({ env: { AI_MODE: "mock" } }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));

const { appearsIn, groundGroups, extractRequirements } = await import("./requirements");

describe("appearsIn", () => {
  it("matches whole words only", () => {
    expect(appearsIn("Go", "We are going places")).toBe(false);
    expect(appearsIn("Go", "Strong Go or Rust skills")).toBe(true);
    expect(appearsIn("Java", "Expert in JavaScript")).toBe(false);
  });

  it("tolerates punctuation and aliases", () => {
    expect(appearsIn("Node.js", "Experience with NodeJS")).toBe(true);
    expect(appearsIn("PostgreSQL", "We use Postgres heavily.")).toBe(true);
    expect(appearsIn("Spring Boot", "built on springboot")).toBe(true);
    expect(appearsIn("C++", "modern C++ (17+)")).toBe(true);
  });
});

describe("groundGroups", () => {
  const text = "Requirements: Java or Kotlin, PostgreSQL, Docker.";

  it("drops requirements that are not in the posting (hallucinations)", () => {
    const { groups, dropped } = groundGroups(
      [
        { label: "Docker", anyOf: ["Docker"], quote: "Docker" },
        { label: "Rust", anyOf: ["Rust"], quote: "Rust experience" },
      ],
      text,
    );
    expect(groups.map((g) => g.label)).toEqual(["Docker"]);
    expect(dropped).toBe(1);
  });

  it("removes invented alternatives and merges duplicates", () => {
    const { groups } = groundGroups(
      [
        { label: "Java or Scala", anyOf: ["Java", "Scala"], quote: "" },
        { label: "Postgres", anyOf: ["Postgres"], quote: "" },
        { label: "PostgreSQL", anyOf: ["PostgreSQL"], quote: "PostgreSQL" },
      ],
      text,
    );
    expect(groups).toEqual([
      { label: "Java", anyOf: ["Java"], quote: "" },
      { label: "Postgres", anyOf: ["Postgres"], quote: "" },
    ]);
  });
});

describe("extractRequirements (mock mode)", () => {
  it("separates required, alternatives and nice-to-haves", async () => {
    const posting = `Senior Backend Engineer
We are hiring a backend engineer to build our payments platform.
Requirements:
- 5+ years with Java or Kotlin
- PostgreSQL and Docker in production
Nice to have:
- Kubernetes, Terraform`;
    const { analysis } = await extractRequirements(posting, { userId: "u1" });
    expect(analysis.title).toBe("Senior Backend Engineer");
    expect(analysis.requiredGroups.map((g) => g.label).sort()).toEqual(
      ["Docker", "Java or Kotlin", "PostgreSQL"].sort(),
    );
    expect(analysis.preferredSkills.sort()).toEqual(["Kubernetes", "Terraform"]);
  });

  it("rejects descriptions that are too short", async () => {
    await expect(extractRequirements("Java dev", { userId: "u1" })).rejects.toThrow(/too short/);
  });
});
