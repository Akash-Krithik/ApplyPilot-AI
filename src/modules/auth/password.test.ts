import { describe, it, expect } from "vitest";
import { validatePasswordStrength } from "./password";

describe("validatePasswordStrength", () => {
  it("accepts a strong password", () => {
    const r = validatePasswordStrength("Str0ngPass");
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it("rejects a short password", () => {
    const r = validatePasswordStrength("Ab1");
    expect(r.valid).toBe(false);
    expect(r.errors).toContain("Password must be at least 8 characters.");
  });

  it("requires mixed case and a digit", () => {
    expect(validatePasswordStrength("alllowercase").valid).toBe(false);
    expect(validatePasswordStrength("ALLUPPERCASE").valid).toBe(false);
    expect(validatePasswordStrength("NoDigitsHere").valid).toBe(false);
  });

  it("rejects passwords longer than the bcrypt 72-byte limit", () => {
    const r = validatePasswordStrength("A1" + "a".repeat(71));
    expect(r.valid).toBe(false);
    expect(r.errors).toContain("Password must be at most 72 characters.");
  });

  it("collects multiple errors at once", () => {
    const r = validatePasswordStrength("abc");
    expect(r.errors.length).toBeGreaterThan(1);
  });
});
