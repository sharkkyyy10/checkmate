import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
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

test("every page comes with security headers and can't be framed", async ({ page, request, baseURL }) => {
  for (const path of ["/", "/deal", "/boot.js"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("no-referrer");
    expect(headers["strict-transport-security"], path).toContain("max-age=");
  }
  await page.route("https://other.test/", (route) =>
    route.fulfill({ contentType: "text/html", body: `<iframe src="${baseURL}/"></iframe>` }),
  );
  await page.goto("https://other.test/");
  await expect(page.frameLocator("iframe").locator("main")).toHaveCount(0);
});

test("a script from another version makes the page reload until it works", async ({ page }) => {
  let broken = 2;
  await page.route("**/assets/index-*.js", (route) =>
    broken-- > 0
      ? route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" })
      : route.continue(),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
  expect(broken).toBeLessThan(0);
});

test("a wrong script that the browser has cached for a year is replaced", async ({ page }) => {
  const dist = fileURLToPath(new URL("../dist/", import.meta.url));
  const types: Record<string, string> = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
  };
  let wrong = 1;
  const server = createServer(async (request, response) => {
    const path = (request.url ?? "/").split("?")[0] as string;
    const year = { "Cache-Control": "public, max-age=31536000, immutable" };
    if (/index-[^/]*\.js$/.test(path) && wrong-- > 0) {
      response.writeHead(200, { "Content-Type": "text/html", ...year }).end("<!doctype html>");
      return;
    }
    try {
      const body = await readFile(join(dist, path === "/" ? "index.html" : path));
      const headers = path.startsWith("/assets/") ? year : { "Cache-Control": "no-store" };
      response.writeHead(200, { "Content-Type": types[extname(path)] ?? "text/html", ...headers }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10_000 });
    expect(wrong).toBeLessThan(0);
  } finally {
    server.close();
  }
});
