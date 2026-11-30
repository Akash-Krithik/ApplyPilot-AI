import { describe, it, expect } from "vitest";
import { htmlToText } from "./html";
import { parseBoardUrl } from "./providers";
import { matchesTargets, findApplyEmail } from "./filter";

describe("parseBoardUrl", () => {
  it("recognizes the three official boards", () => {
    expect(parseBoardUrl("https://boards.greenhouse.io/stripe")).toEqual({ provider: "GREENHOUSE", slug: "stripe" });
    expect(parseBoardUrl("job-boards.greenhouse.io/stripe/jobs/123")).toEqual({ provider: "GREENHOUSE", slug: "stripe" });
    expect(parseBoardUrl("https://boards.greenhouse.io/embed/job_board?for=acme")).toEqual({ provider: "GREENHOUSE", slug: "acme" });
    expect(parseBoardUrl("https://jobs.lever.co/palantir/abc")).toEqual({ provider: "LEVER", slug: "palantir" });
    expect(parseBoardUrl("https://jobs.ashbyhq.com/notion")).toEqual({ provider: "ASHBY", slug: "notion" });
  });

  it("rejects other sites and junk", () => {
    expect(parseBoardUrl("https://www.linkedin.com/jobs/view/1")).toBeNull();
    expect(parseBoardUrl("https://evil.com/boards.greenhouse.io/x")).toBeNull();
    expect(parseBoardUrl("not a url at all")).toBeNull();
    expect(parseBoardUrl("https://jobs.lever.co/")).toBeNull();
  });
});

describe("htmlToText", () => {
  it("decodes Greenhouse's escaped HTML into readable text", () => {
    const html = "&lt;p&gt;We use &lt;strong&gt;Go&lt;/strong&gt; &amp;amp; Kafka.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Java or Kotlin&lt;/li&gt;&lt;/ul&gt;";
    expect(htmlToText(html)).toBe("We use Go & Kafka.\n\n- Java or Kotlin");
  });
  it("drops scripts", () => {
    expect(htmlToText("<p>Hi</p><script>alert(1)</script>")).toBe("Hi");
  });
});

describe("matchesTargets", () => {
  const p = { title: "Senior Backend Engineer", location: "Bengaluru, India" };
  it("needs a role match and, if set, a location match", () => {
    expect(matchesTargets(p, ["backend engineer"], [])).toBe(true);
    expect(matchesTargets(p, ["backend engineer"], ["Bengaluru", "Remote"])).toBe(true);
    expect(matchesTargets(p, ["backend engineer"], ["Remote"])).toBe(false);
    expect(matchesTargets(p, ["designer"], [])).toBe(false);
  });
  it("matches whole words and finds nothing when no roles are set", () => {
    expect(matchesTargets({ title: "Engineering Manager", location: "" }, ["engineer"], [])).toBe(false);
    expect(matchesTargets(p, [], [])).toBe(false);
  });
});

describe("findApplyEmail", () => {
  it("finds an application address and skips no-reply/privacy ones", () => {
    expect(findApplyEmail("Questions: privacy@acme.com. Send CV to Careers@Acme.com")).toBe("careers@acme.com");
    expect(findApplyEmail("no emails here")).toBeNull();
  });
});
