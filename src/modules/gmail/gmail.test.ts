import { describe, it, expect } from "vitest";
import { buildRawEmail, isValidEmail } from "./mime";
import { encryptSecret, decryptSecret } from "@/lib/crypto";

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");

describe("buildRawEmail", () => {
  it("builds a plain email with encoded body", () => {
    const msg = decode(buildRawEmail({ from: "me@x.com", to: "hr@acme.com", subject: "Hello", body: "Hi\nthere" }));
    expect(msg).toContain("To: hr@acme.com");
    expect(msg).toContain("Subject: Hello");
    const b64 = msg.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(b64, "base64").toString()).toBe("Hi\r\nthere");
  });

  it("blocks header injection through subject and rejects bad recipients", () => {
    const msg = decode(
      buildRawEmail({ from: "me@x.com", to: "hr@acme.com", subject: "Hi\r\nBcc: victim@evil.com", body: "x" }),
    );
    expect(msg).not.toMatch(/\r\nBcc:/);
    expect(() => buildRawEmail({ from: "a@b.com", to: "hr@acme.com\r\nBcc: x@y.com", subject: "s", body: "b" })).toThrow();
    expect(isValidEmail("not-an-email")).toBe(false);
  });

  it("encodes non-ASCII subjects and adds the attachment", () => {
    const msg = decode(
      buildRawEmail({
        from: "me@x.com",
        to: "hr@acme.com",
        subject: "Application — Engineer",
        body: "b",
        attachment: { filename: "My Resume.pdf", mimeType: "application/pdf", data: Buffer.from("%PDF-1.4 test") },
      }),
    );
    expect(msg).toContain("Subject: =?UTF-8?B?");
    expect(msg).toContain('Content-Disposition: attachment; filename="My Resume.pdf"');
    expect(msg).toContain(Buffer.from("%PDF-1.4 test").toString("base64"));
  });
});

describe("encryptSecret", () => {
  it("round-trips and fails with the wrong key or purpose", () => {
    const enc = encryptSecret("refresh-token-123", "secret-a", "gmail");
    expect(enc).not.toContain("refresh-token-123");
    expect(decryptSecret(enc, "secret-a", "gmail")).toBe("refresh-token-123");
    expect(() => decryptSecret(enc, "secret-b", "gmail")).toThrow();
    expect(() => decryptSecret(enc, "secret-a", "other")).toThrow();
  });
});
