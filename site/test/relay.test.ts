import { beforeEach, describe, expect, it } from "vitest";
import { createRelayEnv, relayFetch } from "../tools/relay.ts";

let relay: ReturnType<typeof createRelayEnv>;
beforeEach(() => {
  relay = createRelayEnv();
});

async function call(method: string, path: string, body?: unknown, key?: string, ip = "198.51.100.7") {
  const headers = new Headers({ "cf-connecting-ip": ip });
  if (key) headers.set("x-write-key", key);
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const reply = await relayFetch(relay.env, new Request(`https://relay.test${path}`, init));
  return { status: reply.status, body: (await reply.json()) as Record<string, unknown> };
}

async function open() {
  const created = await call("POST", "/api/deals", { blob: "AAAA" });
  return { id: String(created.body.id), keyA: String(created.body.writeKey) };
}

describe("blind-deal relay", () => {
  it("reports database health", async () => {
    expect(await call("GET", "/api/health")).toEqual({ status: 200, body: { db: "ok" } });
  });

  it("enforces the step order, one responder, and per-role keys", async () => {
    const { id, keyA } = await open();
    expect((await call("POST", `/api/deals/${id}/result`, { blob: "CCCC" }, keyA)).status).toBe(409);
    const answer = await call("POST", `/api/deals/${id}/respond`, { blob: "BBBB" });
    expect(answer.status).toBe(200);
    const keyB = String(answer.body.writeKey);
    expect((await call("POST", `/api/deals/${id}/respond`, { blob: "BBBB" })).status).toBe(409);
    expect((await call("POST", `/api/deals/${id}/result`, { blob: "CCCC" }, keyB)).status).toBe(403);
    expect((await call("POST", `/api/deals/${id}/ranks`, { blob: "DDDD" }, keyB)).status).toBe(409);
    expect((await call("POST", `/api/deals/${id}/result`, { blob: "CCCC" }, keyA)).status).toBe(200);
    expect((await call("POST", `/api/deals/${id}/ranks`, { blob: "DDDD" }, keyA)).status).toBe(403);
    expect((await call("POST", `/api/deals/${id}/ranks`, { blob: "DDDD" }, keyB)).status).toBe(200);
    const final = await call("GET", `/api/deals/${id}`);
    expect(final.body).toMatchObject({ step: 4, blob1: "AAAA", blob2: "BBBB", blob3: "CCCC", blob4: "DDDD" });
  });

  it("lets either party delete, and nobody else", async () => {
    const { id } = await open();
    const keyB = String((await call("POST", `/api/deals/${id}/respond`, { blob: "BBBB" })).body.writeKey);
    expect((await call("DELETE", `/api/deals/${id}`, undefined, "wrong")).status).toBe(403);
    expect((await call("DELETE", `/api/deals/${id}`, undefined, keyB)).status).toBe(200);
    expect((await call("GET", `/api/deals/${id}`)).status).toBe(404);
  });

  it("hides expired deals and rejects malformed or oversized blobs", async () => {
    const { id } = await open();
    relay.db.prepare("UPDATE deals SET expires_at = 1 WHERE id = ?1").run(id);
    expect((await call("GET", `/api/deals/${id}`)).status).toBe(404);
    expect((await call("POST", "/api/deals", { blob: "not base64!" })).status).toBe(400);
    expect((await call("POST", "/api/deals", { blob: "A".repeat(512 * 1024 + 1) })).status).toBe(400);
  });

  it("limits each address to 30 new deals a day and never stores the address", async () => {
    for (let i = 0; i < 30; i++)
      expect((await call("POST", "/api/deals", { blob: "AAAA" })).status).toBe(201);
    expect((await call("POST", "/api/deals", { blob: "AAAA" })).status).toBe(429);
    expect((await call("POST", "/api/deals", { blob: "AAAA" }, undefined, "198.51.100.8")).status).toBe(201);
    expect(JSON.stringify(relay.db.prepare("SELECT * FROM ip_hits").all())).not.toContain("198.51.100");
  });

  it("only sends the messages when there is news", async () => {
    const { id } = await open();
    expect((await call("GET", `/api/deals/${id}`)).body.blob1).toBe("AAAA");
    expect((await call("GET", `/api/deals/${id}?after=0`)).body.blob1).toBe("AAAA");
    expect((await call("GET", `/api/deals/${id}?after=1`)).body).toEqual({
      id,
      step: 1,
      expiresAt: expect.any(Number),
    });
    await call("POST", `/api/deals/${id}/respond`, { blob: "BBBB" });
    expect((await call("GET", `/api/deals/${id}?after=1`)).body).toMatchObject({
      step: 2,
      blob1: "AAAA",
      blob2: "BBBB",
    });
    expect((await call("GET", `/api/deals/${id}?after=x`)).body.blob2).toBe("BBBB");
  });

  it("accepts the largest message", async () => {
    expect((await call("POST", "/api/deals", { blob: "A".repeat(512 * 1024) })).status).toBe(201);
  });
});
