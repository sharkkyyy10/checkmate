/** The user's own text endpoint. Off by default; everything stays in this browser's localStorage. */
export interface Endpoint {
  readonly enabled: boolean;
  readonly url: string;
  readonly model: string;
  readonly key: string;
}

/** public/boot.js reads the same key before the page loads, to allow connections to this one origin. */
const STORAGE_KEY = "checkmate.byo";
export const NO_ENDPOINT: Endpoint = { enabled: false, url: "", model: "", key: "" };

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Completes a base URL to the usual chat-completions path. Only https is accepted. */
export function completionsUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const path = url.pathname.replace(/\/+$/, "");
  if (!path.endsWith("/chat/completions")) url.pathname = `${path}/chat/completions`;
  return url.href;
}

export function loadEndpoint(storage: KeyValue = localStorage): Endpoint {
  try {
    const stored = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as Partial<Endpoint> | null;
    if (!stored || typeof stored.url !== "string" || !completionsUrl(stored.url)) return NO_ENDPOINT;
    return {
      enabled: stored.enabled === true,
      url: stored.url,
      model: typeof stored.model === "string" ? stored.model : "",
      key: typeof stored.key === "string" ? stored.key : "",
    };
  } catch {
    return NO_ENDPOINT;
  }
}

export function saveEndpoint(endpoint: Endpoint, storage: KeyValue = localStorage): string | null {
  const url = completionsUrl(endpoint.url);
  if (!url) return "Use a full https:// address, for example https://example.org/v1.";
  if (!endpoint.model.trim()) return "Add the model name your endpoint expects.";
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ enabled: true, url, model: endpoint.model.trim(), key: endpoint.key.trim() }),
  );
  return null;
}

/** Removes the key, the address and the switch in one go. */
export function forgetEndpoint(storage: KeyValue = localStorage): void {
  storage.removeItem(STORAGE_KEY);
}
