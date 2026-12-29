import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Plugin } from "vite";
import worker from "../../worker/index.js";

/** The slice of the D1 API that worker/index.js uses, backed by an in-memory SQLite database. */
class Statement {
  private args: SQLInputValue[] = [];
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
  ) {}
  bind(...args: SQLInputValue[]): Statement {
    const next = new Statement(this.db, this.sql);
    next.args = args;
    return next;
  }
  async first(): Promise<unknown> {
    return this.db.prepare(this.sql).get(...this.args) ?? null;
  }
  async run(): Promise<{ meta: { changes: number } }> {
    return { meta: { changes: Number(this.db.prepare(this.sql).run(...this.args).changes) } };
  }
}

export interface RelayEnv {
  DB: { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown[]> };
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export function createRelayEnv(): { env: RelayEnv; db: DatabaseSync } {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../../worker/schema.sql", import.meta.url), "utf8"));
  const env: RelayEnv = {
    DB: {
      prepare: (sql) => new Statement(db, sql),
      batch: async (list) => {
        const out: unknown[] = [];
        for (const statement of list) out.push(await statement.run());
        return out;
      },
    },
    ASSETS: { fetch: async () => new Response("not found", { status: 404 }) },
  };
  return { env, db };
}

export function relayFetch(env: RelayEnv, request: Request): Promise<Response> {
  return (worker as { fetch(request: Request, env: RelayEnv): Promise<Response> }).fetch(request, env);
}

async function handle(env: RelayEnv, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    if (typeof value === "string") headers.set(name, value);
  const method = req.method ?? "GET";
  const init: RequestInit = { method, headers };
  if (method !== "GET" && method !== "HEAD") init.body = Buffer.concat(chunks);
  const reply = await relayFetch(env, new Request(`http://localhost${req.url}`, init));
  res.writeHead(reply.status, Object.fromEntries(reply.headers));
  res.end(Buffer.from(await reply.arrayBuffer()));
}

/** Runs the real worker's API routes behind `vite dev` and `vite preview`. */
export function relayServer(): Plugin {
  const { env } = createRelayEnv();
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.startsWith("/api/") || req.url === "/healthz") void handle(env, req, res);
    else next();
  };
  return {
    name: "checkmate-relay",
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}
