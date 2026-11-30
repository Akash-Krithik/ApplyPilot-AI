/**
 * End-to-end smoke test of the core funnel, driven in a real browser:
 *   register -> login -> upload resume -> paste job -> see match ->
 *   confirm a missing skill -> tailor resume -> mark applied -> record outcome
 *   -> download data -> delete account.
 *
 * Run against a server in AI_MODE=mock (no AI cost):
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e
 * Uses the `playwright` library directly (no extra test-runner dependency).
 */
import { chromium, type Page } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const HEADED = process.env.E2E_HEADED === "1";

const RESUME = `Test Candidate
Backend Engineer
Experience
- Contributed to the payments service in Kotlin, reducing latency by 30%.
- Built REST APIs backed by PostgreSQL for 3 internal teams.
- Wrote internal documentation and onboarding guides for new engineers.
Skills: Kotlin, PostgreSQL, REST APIs`;

const POSTING = `Backend Engineer
We are hiring a backend engineer to build our payments platform.
Requirements:
- Java or Kotlin
- PostgreSQL
- Docker
- AWS
- Designing REST APIs
Nice to have:
- Kubernetes`;

async function step(name: string, fn: () => Promise<void>) {
  const t = Date.now();
  try {
    await fn();
    console.log(`  ✓ ${name} (${Date.now() - t} ms)`);
  } catch (err) {
    console.log(`  ✗ ${name}`);
    throw err;
  }
}

async function main() {
  // Prefer Playwright's bundled browser; fall back to installed Chrome / Edge.
  let browser;
  for (const channel of [undefined, "chrome", "msedge"] as const) {
    try {
      browser = await chromium.launch({ headless: !HEADED, channel });
      break;
    } catch {
      /* try the next option */
    }
  }
  if (!browser) throw new Error("No browser found. Run `npx playwright install chromium`.");
  const page: Page = await browser.newPage({ acceptDownloads: true });
  page.setDefaultTimeout(20_000);
  const email = `e2e-${Date.now()}@example.test`;
  const password = "E2e-test-password-123";
  const dir = mkdtempSync(path.join(tmpdir(), "applypilot-e2e-"));
  const resumeFile = path.join(dir, "resume.txt");
  writeFileSync(resumeFile, RESUME);

  console.log(`E2E against ${BASE}`);
  try {
    await step("register", async () => {
      await page.goto(`${BASE}/register`);
      await page.fill('input[name="name"]', "E2E Tester");
      await page.fill('input[name="email"]', email);
      await page.fill('input[name="password"]', password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/login/);
    });

    await step("login", async () => {
      await page.fill('input[name="email"]', email);
      await page.fill('input[name="password"]', password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/dashboard/);
      await page.getByText("Next step").waitFor();
    });

    await step("upload and analyze resume", async () => {
      await page.goto(`${BASE}/dashboard/resumes`);
      await page.setInputFiles('input[type="file"]', resumeFile);
      await page.getByText("Analysis complete").waitFor({ timeout: 30_000 });
    });

    await step("paste a job and see the match", async () => {
      await page.goto(`${BASE}/dashboard/jobs`);
      await page.getByText("+ Paste a job posting").click();
      await page.fill("#job-description", POSTING);
      await page.getByRole("button", { name: "Check my match" }).click();
      await page.waitForURL(/\/dashboard\/jobs\/[a-z0-9]+$/);
      await page.getByRole("heading", { name: "Your match" }).waitFor();
      const body = await page.textContent("body");
      assert.match(body ?? "", /of 5 required skills/, "shows the required-skill count");
    });

    await step("confirm a missing skill (one-question recovery)", async () => {
      const before = await page.textContent("body");
      await page.getByRole("button", { name: "I have this" }).first().click();
      await page.locator("textarea[id^='confirm-']").fill("Used it daily on the payments team for local development and CI.");
      await page.getByRole("button", { name: "Confirm" }).click();
      await page.getByText("(confirmed by you)").waitFor();
      const after = await page.textContent("body");
      assert.notEqual(before, after);
    });

    await step("create a tailored resume", async () => {
      await page.getByRole("button", { name: "Create tailored resume" }).click();
      await page.getByText("View full resume / save as PDF →").waitFor({ timeout: 30_000 });
      await page.getByText("View full resume / save as PDF →").click();
      await page.getByText("PROFESSIONAL SUMMARY").waitFor();
      const dl = page.waitForEvent("download");
      await page.getByText("Download Word (.docx)").click();
      const file = await dl;
      assert.match(file.suggestedFilename(), /\.docx$/);
      await page.goBack();
    });

    await step("mark as applied and record an interview", async () => {
      await page.getByRole("button", { name: /Mark as applied/ }).click();
      await page.getByText(/You applied on/).waitFor();
      await page.goto(`${BASE}/dashboard/applications`);
      await page.selectOption("select[id^='outcome-']", "INTERVIEW");
      await page.getByText(/1\s*Interviews \/ offers/).waitFor().catch(() => undefined);
      await page.reload();
      assert.equal(await page.locator("select[id^='outcome-']").inputValue(), "INTERVIEW");
    });

    await step("download my data", async () => {
      await page.goto(`${BASE}/dashboard/settings`);
      const dl = page.waitForEvent("download");
      await page.getByText("Download my data (JSON)").click();
      const file = await dl;
      assert.match(file.suggestedFilename(), /applypilot-data-.*\.json$/);
    });

    await step("delete the account", async () => {
      await page.getByRole("button", { name: "Delete my account…" }).click();
      await page.fill("#delete-confirm", "DELETE");
      await page.getByRole("button", { name: "Permanently delete" }).click();
      await page.waitForURL(/deleted=1/);
      await page.getByText("Your account and all its data have been deleted.").waitFor();
    });

    console.log("E2E passed");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
