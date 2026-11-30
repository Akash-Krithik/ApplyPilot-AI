import { describe, it, expect } from "vitest";
import { isHeading, tailoredToDocx } from "./docx";

describe("tailoredToDocx", () => {
  it("detects section headings but not sentences", () => {
    expect(isHeading("PROFESSIONAL SUMMARY")).toBe(true);
    expect(isHeading("EXPERIENCE")).toBe(true);
    expect(isHeading("Built REST APIs.")).toBe(false);
    expect(isHeading("AWS")).toBe(true); // short all-caps lines read as headings; acceptable
  });

  it("produces a valid .docx (zip) file", async () => {
    const buf = await tailoredToDocx("PROFESSIONAL SUMMARY\nBackend engineer.\n\nEXPERIENCE\n- Built APIs\n- Shipped features");
    expect(buf.subarray(0, 2).toString()).toBe("PK"); // docx is a zip archive
    expect(buf.length).toBeGreaterThan(1000);
  });
});
