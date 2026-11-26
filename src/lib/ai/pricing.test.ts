import { describe, it, expect } from "vitest";
import { costMicros, worstCaseMicros, priceFor, estimateTokens } from "./pricing";

describe("costMicros", () => {
  it("prices a Sonnet tailoring call like the plan's estimate", () => {
    // 2,200 in / 600 out on Sonnet 5.5 = $0.0104
    expect(costMicros("claude-sonnet-5-5", { inputTokens: 2200, outputTokens: 600 })).toBe(10_400);
  });

  it("prices a Haiku extraction call", () => {
    // 1,000 in / 150 out on Haiku 5.5 = $0.000175
    expect(costMicros("claude-haiku-5-5", { inputTokens: 1000, outputTokens: 150 })).toBe(175);
  });

  it("charges cache reads and writes at their own rates", () => {
    const c = costMicros("claude-opus-5-5", {
      inputTokens: 100,
      outputTokens: 0,
      cacheWriteTokens: 1000,
      cacheReadTokens: 10_000,
    });
    // 100×4 + 1000×5 + 10000×0.2 = 400 + 5000 + 2000
    expect(c).toBe(7400);
  });

  it("switches Haiku to the long-prompt rate above 100K input tokens", () => {
    expect(costMicros("claude-haiku-5-5", { inputTokens: 200_000, outputTokens: 0 })).toBe(100_000);
  });

  it("prices unknown models at the most expensive known rate (fail safe)", () => {
    expect(priceFor("some-future-model").output).toBe(25);
  });
});

describe("worstCaseMicros", () => {
  it("assumes full max_tokens output and pessimistic input", () => {
    // 3000 chars -> 1000 tokens; Haiku: 1000×0.1 + 4000×0.5 = 2100
    expect(estimateTokens(3000)).toBe(1000);
    expect(worstCaseMicros("claude-haiku-5-5", 3000, 4000)).toBe(2100);
  });
});
