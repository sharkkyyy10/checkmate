import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("home page loads with no console errors and no failed requests", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("requestfailed", (r) => problems.push(`failed ${r.url()}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page).toHaveTitle(/^Checkmate/);
  expect(problems).toEqual([]);
});

test("home page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
});

test("reduced motion turns autoplaying animation off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).toHaveAttribute("data-motion", "on");
});

test("choosing a sample changes the conversation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".bubble").first()).toContainText("deposit");
  await page.getByLabel("Sample conversation").selectOption("friend-fr");
  await expect(page.locator(".bubble").first()).toContainText("samedi");
});

test("OCR assets are served from our own origin", async ({ request }) => {
  for (const path of [
    "/tesseract/worker.min.js",
    "/tesseract/lang/eng.traineddata.gz",
    "/tesseract/lang/fra.traineddata.gz",
  ]) {
    const reply = await request.get(path);
    expect(reply.status()).toBe(200);
    expect((await reply.body()).length).toBeGreaterThan(50_000);
  }
});
