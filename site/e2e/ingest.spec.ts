import { expect, test } from "@playwright/test";
import { draw, SCREENSHOTS } from "../test/screenshots.ts";

test("pasted text can be corrected before the analysis", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Paste text" }).click();
  await page
    .getByLabel("Conversation", { exact: true })
    .fill("Ana: Can you pay me back the 40 euros?\nLuc: Later.\nAna: <b>When?</b>");
  await page.getByRole("button", { name: "Read the conversation" }).click();
  await expect(page.getByLabel("Message 1", { exact: true })).toHaveValue(
    "Can you pay me back the 40 euros?",
  );
  await page.getByLabel("Which one is you?").selectOption("Luc");
  await expect(page.getByRole("button", { name: "Message 1 is from them. Change" })).toBeVisible();
  await page.getByLabel("Which one is you?").selectOption("Ana");
  await page.getByLabel("Message 2", { exact: true }).fill("Later, I'm busy.");
  await page.getByRole("button", { name: "Analyse" }).click();
  await expect(page.locator(".thread .bubble")).toHaveText([
    "Can you pay me back the 40 euros?",
    "Later, I'm busy.",
    "<b>When?</b>",
  ]);
  await expect(page.locator(".msg.me")).toHaveCount(2);
});

test("a screenshot is read on the device, without leaving our origin", async ({ page }) => {
  const shot = SCREENSHOTS.find((s) => s.name === "dark-mode");
  if (!shot) throw new Error("missing screenshot");
  const requests: Array<{ url: string; method: string }> = [];
  page.on("request", (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto("/");
  await page.getByRole("button", { name: "Screenshots" }).click();
  await page.getByLabel("Screenshots", { exact: true }).setInputFiles({
    name: "chat.png",
    mimeType: "image/png",
    buffer: await draw(shot).encode("png"),
  });
  await page.getByRole("button", { name: "Read the screenshots" }).click();
  await expect(page.getByText(`Found ${shot.messages.length} messages`)).toBeVisible({ timeout: 25_000 });
  for (const [i, [speaker, text]] of shot.messages.entries()) {
    await expect(page.getByLabel(`Message ${i + 1}`, { exact: true })).toHaveValue(text);
    const who = speaker === "me" ? "you" : "them";
    await expect(page.getByRole("button", { name: `Message ${i + 1} is from ${who}. Change` })).toBeVisible();
  }
  const origin = new URL(page.url()).origin;
  for (const { url, method } of requests) {
    expect(url.startsWith(origin) || url.startsWith("blob:") || url.startsWith("data:"), url).toBe(true);
    expect(method).toBe("GET");
  }
});

test("files that aren't images are refused with a reason", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Screenshots" }).click();
  await page.getByLabel("Screenshots", { exact: true }).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello"),
  });
  await page.getByRole("button", { name: "Read the screenshots" }).click();
  await expect(page.getByRole("alert")).toContainText("isn't a PNG or JPEG");
});
