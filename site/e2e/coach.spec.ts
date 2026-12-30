import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const draft = (page: Page) => page.getByRole("textbox", { name: "Your draft" });
const tension = async (page: Page) =>
  Number(await page.getByRole("meter", { name: "Tension" }).getAttribute("aria-valuenow"));

test("from a pasted conversation to a rehearsed reply", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Paste text" }).click();
  await page
    .getByLabel("Text of the conversation")
    .fill(
      "Me: Hi, could you return the deposit of £500?\nLandlord: I'm busy.\nMe: You never answer me!!\nLandlord: Calm down.",
    );
  await page.getByRole("button", { name: "Read the conversation" }).click();
  await expect(page.getByRole("meter")).toHaveCount(0);
  await page.getByRole("button", { name: "Analyse" }).click();

  await expect(page.getByRole("meter")).toHaveCount(3);
  expect(await tension(page)).toBeGreaterThan(20);
  await page
    .getByText(/^Why \d+\?$/)
    .first()
    .click();
  await expect(page.locator(".reasons").first()).toContainText("blame");

  const card = page.locator(".card").nth(1);
  const text = await card.locator(".card-text").innerText();
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(draft(page)).toHaveValue(text);

  const board = page.getByRole("group", { name: /Futures tree/ });
  await expect(board.locator(".node")).toHaveCount(40);
  await expect(board.locator(".edge.best")).toHaveCount(3);
  await board.locator(".node").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".detail h3")).toContainText("They:");

  await page.getByRole("button", { name: "Rehearse this" }).click();
  const thread = page.locator(".rehearsal .bubble");
  await expect(thread).toHaveCount(2);
  await expect(thread.first()).toHaveText(text);
  await page.getByRole("button", { name: "Another outcome" }).click();
  await expect(thread).toHaveCount(2);
  await page.getByRole("button", { name: "Rewind to before your message 1" }).click();
  await expect(thread).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Your message" })).toHaveValue(text);
});

test("a manipulative draft is flagged while typing, and can be fixed", async ({ page }) => {
  await page.goto("/");
  await draft(page).fill("Hello. After everything I did for you, answer me now!");
  const flags = page.locator(".composer .flag");
  await expect(flags).toHaveCount(2);
  await expect(flags.first()).toContainText("Guilt-tripping");
  await flags.first().getByRole("button", { name: "Use this wording" }).click();
  await expect(flags).toHaveCount(0);
  await expect(draft(page)).toHaveValue(/^Hello\. I felt hurt/);
});

test("a harmful goal is declined with better ones on offer", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Or say it in your own words").fill("make him feel guilty");
  await page.getByRole("button", { name: "Read my goal" }).click();
  const answer = page.getByRole("status").filter({ hasText: "Try one of these instead" });
  await expect(answer).toBeVisible();
  await answer.getByRole("button", { name: "Repair the relationship" }).click();
  await expect(
    page.getByRole("group", { name: "Your goal" }).getByRole("button", { name: "Repair the relationship" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("every sample renders without errors, and the full page is accessible", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  const options = page.getByLabel("Sample conversation").locator("option");
  await expect(options).toHaveCount(12);
  const ids = await options.evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
  for (const id of ids) {
    await page.getByLabel("Sample conversation").selectOption(id);
    await expect(page.locator(".bubble").first()).toBeVisible();
    await expect(page.locator(".card").first()).toBeVisible();
  }
  await draft(page).fill("You always do this!! It's all in your head.");
  await page.getByRole("button", { name: "Rehearse this" }).click();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  expect(problems).toEqual([]);
});

test("nothing scrolls sideways at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await expect(page.locator(".card").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("without an own endpoint, the page can only talk to its own origin", async ({ page }) => {
  const outside: string[] = [];
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  page.on(
    "request",
    (r) => !r.url().startsWith(origin) && !r.url().startsWith("blob:") && outside.push(r.url()),
  );
  await page.reload();
  await draft(page).fill("I'd like an answer by Friday.");
  await page.getByRole("button", { name: "Rehearse this" }).click();
  await expect(page.getByRole("button", { name: "Rephrase in my voice" })).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-connect", "self");
  const blocked = await page.evaluate(() =>
    fetch("https://example.org/").then(
      () => "allowed",
      () => "blocked",
    ),
  );
  expect(blocked).toBe("blocked");
  expect(outside).toEqual([]);
});

test("an own endpoint is opt-in, limited to one origin, and can be forgotten", async ({ page }) => {
  const bodies: string[] = [];
  await page.route("https://text.example/**", (route) => {
    if (route.request().method() === "POST") bodies.push(route.request().postData() ?? "");
    return route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
      json: { choices: [{ message: { content: "Hey Mr Hale, sorry about my tone." } }] },
    });
  });
  await page.goto("/");
  await page.getByText("Rephrase with your own endpoint (optional, off)").click();
  await page.getByLabel("Address").fill("https://text.example/v1");
  await page.getByLabel("Model").fill("tiny");
  await page.getByLabel("Key", { exact: true }).fill("test-key");
  await page.getByRole("button", { name: "Save and reload" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-connect", "endpoint");
  await page.getByRole("button", { name: "Rephrase in my voice" }).click();
  await expect(draft(page)).toHaveValue("Hey Mr Hale, sorry about my tone.");
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).not.toContain("company policy");
  const other = await page.evaluate(() =>
    fetch("https://example.org/").then(
      () => "allowed",
      () => "blocked",
    ),
  );
  expect(other).toBe("blocked");

  await page.getByText("Rephrase with your own endpoint (optional, on)").click();
  await page.getByRole("button", { name: "Forget key" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-connect", "self");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("the advice says how far to trust it, and the smallest changes can be applied", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/changed all of them at random 200 times/)).toBeVisible();
  await expect(page.locator(".card").first()).toContainText(/First in \d+% of altered models/);
  await draft(page).fill("You always ignore me!! Could you return the £950 by 12 March?");
  const fixes = page.locator(".fixes li");
  await expect(fixes).toHaveCount(3);
  const swap = fixes.filter({ hasText: "Change “always” to “often”" });
  await swap.getByRole("button", { name: "Do it" }).click();
  await expect(draft(page)).toHaveValue("You often ignore me!! Could you return the £950 by 12 March?");
});
