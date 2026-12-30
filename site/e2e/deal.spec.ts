import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";

/** Opens a page in its own context and records everything it sends. */
async function person(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ""}`));
  return { page, sent };
}

async function tick(page: Page, ...values: string[]) {
  for (const value of values) await page.getByRole("checkbox", { name: value, exact: true }).check();
}

/** Goes from ticking to the ranking step and picks a favourite amount, or none. */
async function rank(page: Page, best: string | null, action: string) {
  await page.getByRole("button", { name: "Next: put them in order" }).click();
  if (best === null) return page.getByRole("button", { name: "I have no preference" }).click();
  await page.getByLabel("Best for you: Deposit returned").selectOption(best);
  await expect(page.locator(".ranking li").first()).toContainText(best);
  await page.getByRole("button", { name: action }).click();
}

/** Opens the example deal and returns its link. With several packages, `best` is the favourite amount. */
async function openDeal(page: Page, best: string | null, ...values: string[]): Promise<string> {
  await page.goto("/deal");
  await page.getByRole("button", { name: "Choose what you would accept" }).click();
  await tick(page, ...values);
  await rank(page, best, "Seal and get a link");
  return page.getByLabel("Deal link").inputValue();
}

async function answer(page: Page, link: string, best: string | null, ...values: string[]) {
  await page.goto(link);
  await tick(page, ...values);
  await rank(page, best, "Seal and answer");
}

test("two people reach a deal, and the relay never sees a choice", async ({ browser }) => {
  const a = await person(browser);
  const b = await person(browser);
  const link = await openDeal(a.page, null, "€700", "€800", "€900", "31 January", "shared", "landlord pays");
  await answer(b.page, link, "€800", "€600", "€700", "€800", "31 January", "15 February", "shared");

  for (const { page } of [a, b]) {
    await expect(page.getByRole("heading", { name: "You have a deal to propose" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".terms")).toContainText("€700");
    await expect(page.locator(".terms")).toContainText("31 January");
    await expect(page.locator(".terms")).toContainText("shared");
    await expect(page.getByText("Everything you both accept (2)")).toBeVisible();
  }

  const key = new URLSearchParams(new URL(link).hash.slice(1)).get("k") as string;
  expect(key).toHaveLength(43);
  const wire = [...a.sent, ...b.sent];
  const posts = wire.filter((r) => r.includes('{"blob"'));
  expect(posts).toHaveLength(4);
  for (const request of wire) expect(request).not.toContain(key);
  for (const post of posts) {
    const blob = JSON.parse(post.slice(post.indexOf('{"blob"'))).blob as string;
    const text = post + Buffer.from(blob, "base64url").toString("latin1");
    expect(text).not.toMatch(/\d\d\.\d\d\.\d\d/);
    for (const word of ["Deposit", "700", "shared", "January"]) expect(text).not.toContain(word);
  }

  // The result survives a reload, and a third person can't take part.
  await b.page.reload();
  await expect(b.page.locator(".terms")).toContainText("€700");
  const c = await person(browser);
  await c.page.goto(link);
  await expect(c.page.getByRole("alert")).toContainText("already has an answer");
});

test("both sides rank, see the same fair pick and receipt, and a mediator can check it", async ({
  browser,
}) => {
  const a = await person(browser);
  const b = await person(browser);
  const link = await openDeal(a.page, "€600", "€600", "€700", "€800", "31 January", "shared");
  await answer(b.page, link, "€800", "€600", "€700", "€800", "31 January", "shared", "tenant pays");

  const hashes: string[] = [];
  const files: Array<{ name: string; mimeType: string; buffer: Buffer }> = [];
  for (const { page } of [a, b]) {
    await expect(page.locator(".terms")).toContainText("€700", { timeout: 20_000 });
    await expect(page.getByText("Both browsers have checked")).toBeVisible({ timeout: 20_000 });
    hashes.push(await page.locator(".hash").innerText());
    for (const button of ["Download receipt", "Download my proof"]) {
      const [saved] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: button }).click(),
      ]);
      files.push({
        name: saved.suggestedFilename(),
        mimeType: "application/json",
        buffer: await readFile(await saved.path()),
      });
    }
    await page.getByText("Everything you both accept").click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  }
  expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
  expect(hashes[1]).toBe(hashes[0]);
  const [receiptA, proofA, receiptB, proofB] = files as [
    (typeof files)[0],
    (typeof files)[0],
    (typeof files)[0],
    (typeof files)[0],
  ];
  expect(receiptB.buffer.equals(receiptA.buffer)).toBe(true);

  const mediator = await person(browser);
  await mediator.page.goto("/deal");
  await mediator.page.getByText("Check a receipt").click();
  await mediator.page.getByLabel("Receipt and proof files").setInputFiles([receiptA, proofA, proofB]);
  await expect(mediator.page.getByText(/^Correct:/)).toHaveCount(4);
  const forged = {
    ...receiptA,
    buffer: Buffer.from(receiptA.buffer.toString().replace('"pick": "06.', '"pick": "05.')),
  };
  expect(forged.buffer.equals(receiptA.buffer)).toBe(false);
  await mediator.page.getByLabel("Receipt and proof files").setInputFiles([forged]);
  await expect(mediator.page.getByText(/^Problem:/)).toHaveCount(1);
});

test("no overlap says nothing else, and deleting removes the deal for both", async ({ browser }) => {
  const a = await person(browser);
  const b = await person(browser);
  const link = await openDeal(a.page, "€1200", "€1100", "€1200", "31 January", "shared");
  await answer(b.page, link, "€100", "€100", "€200", "31 January", "shared");
  for (const { page } of [a, b])
    await expect(page.getByRole("heading", { name: "No overlap" })).toBeVisible({ timeout: 20_000 });
  b.page.on("dialog", (dialog) => dialog.accept());
  await b.page.getByRole("button", { name: "Delete this deal" }).click();
  await expect(b.page.getByRole("heading", { name: "Deal deleted" })).toBeVisible();
  await a.page.reload();
  await expect(a.page.getByRole("alert")).toContainText("doesn't exist any more");
});

test("the 40% limit is enforced, and a damaged link is refused", async ({ page, browser }) => {
  const link = await openDeal(page, "€700", "€600", "€700", "31 January", "shared");
  const other = await person(browser);
  await other.page.goto(`${link.slice(0, -4)}AAAA`);
  await expect(other.page.getByRole("alert")).toContainText("not opened");
  await other.page.goto("/deal");
  await other.page.getByRole("button", { name: "Choose what you would accept" }).click();
  for (const box of await other.page.getByRole("checkbox").all()) await box.check();
  await expect(other.page.getByText("That is 108 packages. The limit is 43")).toBeVisible();
  await expect(other.page.getByRole("button", { name: "Next: put them in order" })).toBeDisabled();
});

test("the deal room has no serious accessibility violations", async ({ page }) => {
  await page.goto("/deal");
  const serious = async () =>
    (await new AxeBuilder({ page }).analyze()).violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
  expect(await serious()).toEqual([]);
  await page.getByRole("button", { name: "Choose what you would accept" }).click();
  await expect(page.getByRole("heading", { name: "What would you accept?" })).toBeFocused();
  await page.getByRole("button", { name: "Add a trade-off" }).click();
  expect(await serious()).toEqual([]);
});

test("a lost connection while comparing doesn't strand the deal", async ({ browser }) => {
  const a = await person(browser);
  const b = await person(browser);
  const link = await openDeal(a.page, "€700", "€600", "€700", "31 January", "shared");
  let failures = 0;
  await a.page.route("**/result", (route) => (failures++ < 2 ? route.abort() : route.continue()));
  await answer(b.page, link, "€700", "€700", "€800", "31 January", "shared");
  await expect(a.page.getByText("Both browsers have checked")).toBeVisible({ timeout: 25_000 });
  expect(failures).toBe(3);
});

test("a large deal runs on several cores and still agrees", async ({ browser }) => {
  test.slow();
  const problems: string[] = [];
  const workers: string[] = [];
  const [a, b] = [await person(browser), await person(browser)];
  for (const { page } of [a, b]) {
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    page.on("worker", (w) => workers.push(w.url()));
  }
  await a.page.goto("/deal");
  const values = a.page.getByLabel("Values");
  await values.nth(0).fill("€0..€1200 step 100");
  await values.nth(1).fill("1..31 step 1");
  await values.nth(2).fill("yes, no, shared");
  await expect(a.page.getByText("1,209 possible packages.")).toBeVisible();
  await a.page.getByRole("button", { name: "Choose what you would accept" }).click();
  await tick(a.page, "€600", "€700", "€800", "3", "4", "5", "yes");
  await rank(a.page, "€800", "Seal and get a link");
  const link = await a.page.getByLabel("Deal link").inputValue({ timeout: 40_000 });
  await answer(b.page, link, "€600", "€500", "€600", "€700", "4", "yes", "no");
  for (const { page } of [a, b])
    await expect(page.getByText("Both browsers have checked")).toBeVisible({ timeout: 60_000 });
  const [mine, theirs] = await Promise.all([a, b].map(({ page }) => page.locator(".hash").innerText()));
  expect(mine).toBe(theirs);
  expect(workers.length).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});
