// Edge entry point: static site + blind-deal relay.
// The relay stores three opaque, end-to-end encrypted blobs per deal (the key lives
// in the link fragment, never sent here). Clients run a Diffie-Hellman private set
// intersection over acceptable packages; the relay only orders the steps:
//   step 1: initiator posts blob1 (space + blinded set)      -> write key A
//   step 2: responder posts blob2 once (double-blinded + own) -> write key B
//   step 3: initiator posts blob3 (intersection + A's ranking) -> needs key A
//   step 4: responder posts blob4 (B's ranking of the overlap) -> needs key B
// Both clients then compute the same "fair pick" deterministically.
// Deals expire after 48 hours and can be deleted by the initiator at any time.
const DEAL_ID = /^[A-Za-z0-9_-]{16}$/;
const BLOB = /^[A-Za-z0-9+/=_-]+$/;
const MAX_BLOB = 512 * 1024;
const DEAL_TTL_S = 48 * 3600;
const DEALS_PER_IP_PER_DAY = 30;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const bad = (msg, status = 400) => json({ error: msg }, status);
const now = () => Math.floor(Date.now() / 1000);

async function sha256hex(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomId(bytes = 12) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function readBlob(request) {
  const text = await request.text();
  if (text.length > MAX_BLOB + 64) return null;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body.blob !== "string" || body.blob.length === 0 || body.blob.length > MAX_BLOB || !BLOB.test(body.blob)) {
    return null;
  }
  return body.blob;
}

async function api(request, env, url) {
  const db = env.DB;
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/health" && method === "GET") {
    const row = await db.prepare("SELECT 1 AS ok").first();
    return json({ db: row && row.ok === 1 ? "ok" : "down" });
  }

  if (path === "/api/deals" && method === "POST") {
    const blob = await readBlob(request);
    if (!blob) return bad("body must be {blob: base64 string <= 512 KiB}");
    const day = Math.floor(now() / 86400);
    const ipHash = await sha256hex(`${request.headers.get("cf-connecting-ip") || "0.0.0.0"}|${day}|deals`);
    await db.prepare("DELETE FROM deals WHERE expires_at < ?1").bind(now()).run();
    await db.prepare("DELETE FROM ip_hits WHERE day < ?1").bind(day).run();
    const hits = await db.prepare("SELECT n FROM ip_hits WHERE ip_hash = ?1 AND day = ?2").bind(ipHash, day).first();
    if (hits && hits.n >= DEALS_PER_IP_PER_DAY) return bad("daily deal limit reached", 429);
    const id = randomId(12);
    const keyA = randomId(24);
    const expires = now() + DEAL_TTL_S;
    await db.batch([
      db
        .prepare(
          "INSERT INTO deals (id, key_a_hash, key_b_hash, step, blob1, blob2, blob3, blob4, expires_at) VALUES (?1, ?2, NULL, 1, ?3, NULL, NULL, NULL, ?4)",
        )
        .bind(id, await sha256hex(keyA), blob, expires),
      db
        .prepare("INSERT INTO ip_hits (ip_hash, day, n) VALUES (?1, ?2, 1) ON CONFLICT(ip_hash, day) DO UPDATE SET n = n + 1")
        .bind(ipHash, day),
    ]);
    return json({ id, writeKey: keyA, expiresAt: expires }, 201);
  }

  const m = path.match(/^\/api\/deals\/([^/]+)(\/respond|\/result|\/ranks)?$/);
  if (!m) return bad("not found", 404);
  const id = m[1];
  if (!DEAL_ID.test(id)) return bad("bad deal id");
  const deal = await db
    .prepare("SELECT step, key_a_hash, key_b_hash, expires_at FROM deals WHERE id = ?1")
    .bind(id)
    .first();
  if (!deal || deal.expires_at < now()) return bad("deal not found or expired", 404);
  const keyHash = await sha256hex(request.headers.get("x-write-key") || "");

  if (!m[2] && method === "GET") {
    // Clients poll with ?after=<step they know>. The blobs are large, so they only travel when there is news.
    const after = Number(url.searchParams.get("after") || 0);
    if (deal.step <= after) return json({ id, step: deal.step, expiresAt: deal.expires_at });
    // Read the step again together with the blobs, so that the two always belong together.
    const full = await db.prepare("SELECT step, blob1, blob2, blob3, blob4 FROM deals WHERE id = ?1").bind(id).first();
    if (!full) return bad("deal not found or expired", 404);
    return json({ id, ...full, expiresAt: deal.expires_at });
  }

  if (m[2] === "/respond" && method === "POST") {
    const blob = await readBlob(request);
    if (!blob) return bad("body must be {blob: base64 string <= 512 KiB}");
    const keyB = randomId(24);
    // Atomic single-responder rule: only succeeds while step is still 1.
    const res = await db
      .prepare("UPDATE deals SET step = 2, blob2 = ?1, key_b_hash = ?2 WHERE id = ?3 AND step = 1")
      .bind(blob, await sha256hex(keyB), id)
      .run();
    if (!res.meta || res.meta.changes !== 1) return bad("this deal already has a response", 409);
    return json({ id, step: 2, writeKey: keyB });
  }

  if (m[2] === "/result" && method === "POST") {
    if (keyHash !== deal.key_a_hash) return bad("forbidden", 403);
    const blob = await readBlob(request);
    if (!blob) return bad("body must be {blob: base64 string <= 512 KiB}");
    const res = await db.prepare("UPDATE deals SET step = 3, blob3 = ?1 WHERE id = ?2 AND step = 2").bind(blob, id).run();
    if (!res.meta || res.meta.changes !== 1) return bad("result can only be posted after a response, once", 409);
    return json({ id, step: 3 });
  }

  if (m[2] === "/ranks" && method === "POST") {
    if (deal.key_b_hash === null || keyHash !== deal.key_b_hash) return bad("forbidden", 403);
    const blob = await readBlob(request);
    if (!blob) return bad("body must be {blob: base64 string <= 512 KiB}");
    const res = await db.prepare("UPDATE deals SET step = 4, blob4 = ?1 WHERE id = ?2 AND step = 3").bind(blob, id).run();
    if (!res.meta || res.meta.changes !== 1) return bad("ranks can only be posted after the result, once", 409);
    return json({ id, step: 4 });
  }

  if (!m[2] && method === "DELETE") {
    if (keyHash !== deal.key_a_hash && (deal.key_b_hash === null || keyHash !== deal.key_b_hash)) return bad("forbidden", 403);
    await db.prepare("DELETE FROM deals WHERE id = ?1").bind(id).run();
    return json({ deleted: true });
  }
  return bad("not found", 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/healthz") {
      return new Response("ok", { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
    }
    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(request, env, url);
      } catch {
        return bad("internal error", 500);
      }
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404 && (request.headers.get("accept") || "").includes("text/html")) {
      return env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
    }
    return res;
  },
};
