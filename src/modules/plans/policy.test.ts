import { describe, it, expect } from "vitest";
import { effectivePlan, entitlementsFor, formatPassCode, monthStart } from "./policy";

const LIMITS = {
  freeMonthlyApplications: 20,
  freeMonthlyTailors: 20,
  dailyAiUsd: { FREE: 0.25, PRO: 1, VIP: 5, VIP_PLUS: 20 },
};

describe("effectivePlan", () => {
  it("makes owner emails VIP_PLUS regardless of subscription", () => {
    expect(effectivePlan("Owner@Me.com", ["owner@me.com"], null)).toBe("VIP_PLUS");
  });
  it("only honors ACTIVE subscriptions", () => {
    expect(effectivePlan("a@b.com", [], { plan: "PRO", status: "ACTIVE" })).toBe("PRO");
    expect(effectivePlan("a@b.com", [], { plan: "PRO", status: "PAST_DUE" })).toBe("FREE");
    expect(effectivePlan("a@b.com", [], null)).toBe("FREE");
  });
});

describe("entitlementsFor", () => {
  it("caps only the free plan", () => {
    expect(entitlementsFor("FREE", LIMITS).monthlyApplications).toBe(20);
    expect(entitlementsFor("PRO", LIMITS).monthlyApplications).toBeNull();
    expect(entitlementsFor("VIP", LIMITS).monthlyTailors).toBeNull();
  });
  it("bills usage only for VIP", () => {
    expect(entitlementsFor("VIP", LIMITS).billsUsage).toBe(true);
    expect(entitlementsFor("VIP_PLUS", LIMITS).billsUsage).toBe(false);
  });
  it("converts the daily AI budget to micro-dollars", () => {
    expect(entitlementsFor("VIP_PLUS", LIMITS).dailyAiBudgetMicros).toBe(20_000_000);
  });
});

describe("helpers", () => {
  it("monthStart is the 1st of the month UTC", () => {
    expect(monthStart(new Date("2026-12-17T10:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
  it("formats readable pass codes", () => {
    const code = formatPassCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]), "VIP");
    expect(code).toMatch(/^VIP-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(code.slice(4)).not.toMatch(/[01IO]/); // random part has no look-alike characters
  });
});
