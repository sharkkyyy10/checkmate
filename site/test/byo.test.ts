import { describe, expect, it } from "vitest";
import {
  completionsUrl,
  forgetEndpoint,
  loadEndpoint,
  NO_ENDPOINT,
  saveEndpoint,
} from "../src/byo/endpoint.ts";
import { buildRequest, lostPlaceholders, readReply } from "../src/byo/rephrase.ts";
import { applyRephrase, detectTactics, type Flag } from "../src/engine/manipulation.ts";

function memory() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("own endpoint", () => {
  it("accepts https addresses only and completes the path", () => {
    expect(completionsUrl("https://example.org/v1/")).toBe("https://example.org/v1/chat/completions");
    expect(completionsUrl("https://example.org/v1/chat/completions")).toBe(
      "https://example.org/v1/chat/completions",
    );
    for (const bad of ["http://example.org", "javascript:alert(1)", "example.org", "https://a:b@example.org"])
      expect(completionsUrl(bad)).toBeNull();
  });

  it("is off by default, saves, and forgets everything at once", () => {
    const storage = memory();
    expect(loadEndpoint(storage)).toEqual(NO_ENDPOINT);
    const endpoint = { enabled: true, url: "https://example.org/v1", model: "m", key: "k" };
    expect(saveEndpoint({ ...endpoint, model: "" }, storage)).toMatch(/model/);
    expect(saveEndpoint(endpoint, storage)).toBeNull();
    expect(loadEndpoint(storage)).toMatchObject({ enabled: true, key: "k" });
    forgetEndpoint(storage);
    expect(storage.map.size).toBe(0);
    storage.setItem("checkmate.byo", "{broken");
    expect(loadEndpoint(storage)).toEqual(NO_ENDPOINT);
  });

  it("never sends the other person's words", () => {
    const thread = [
      { speaker: "them", text: "SECRET FROM THEM" },
      ...["one", "two", "three", "four"].map((text) => ({ speaker: "me" as const, text: `mine ${text}` })),
    ] as const;
    const endpoint = { enabled: true, url: "https://example.org", model: "m", key: "k" };
    const body = JSON.stringify(buildRequest(endpoint, "The draft", thread, "en"));
    expect(body).not.toContain("SECRET");
    expect(body).not.toContain("mine one");
    expect(body).toContain("mine four");
    expect(body).toContain("The draft");
  });

  it("reads replies carefully and notices lost placeholders", () => {
    expect(readReply({ choices: [{ message: { content: ' "Hello" ' } }] })).toBe("Hello");
    for (const bad of [null, {}, { choices: [] }, { choices: [{ message: { content: 3 } }] }])
      expect(readReply(bad)).toBeNull();
    expect(lostPlaceholders("Pay [amount] by [date]", "Pay [amount] soon")).toEqual(["[date]"]);
  });
});

describe("applying a healthier wording", () => {
  it("replaces only the flagged sentence", () => {
    const text = "Hello Sam. You're imagining things! See you on Monday.";
    const [flag] = detectTactics(text, "en");
    expect(applyRephrase(text, flag as Flag)).toBe(
      "Hello Sam. I remember it differently. Can we look at what was said and written? See you on Monday.",
    );
  });
});
