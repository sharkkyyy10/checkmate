import type { Blobs, Secrets } from "./flow.ts";

export interface DealState extends Blobs {
  readonly step: 1 | 2 | 3 | 4;
  readonly expiresAt: number;
}

export interface SavedDeal {
  readonly id: string;
  readonly writeKey: string;
  readonly expiresAt: number;
  readonly secrets: Secrets;
}

/** A failure on the way to the relay. Trying again later can help, unlike with a failed check. */
export class RelayError extends Error {
  readonly retry: boolean;
  constructor(message: string, status = 0) {
    super(message);
    this.retry = status !== 404;
  }
}

const FRIENDLY: Readonly<Record<number, string>> = {
  403: "This device isn't allowed to do that for this deal.",
  404: "This deal doesn't exist any more. Deals expire after 48 hours and either side can delete them.",
  409: "Someone has already taken this step.",
  429: "You've opened 30 deals today from this network. Try again tomorrow.",
};

async function call<T>(
  method: string,
  path: string,
  options: { blob?: string; writeKey?: string } = {},
): Promise<T> {
  const init: RequestInit = { method, headers: options.writeKey ? { "x-write-key": options.writeKey } : {} };
  if (options.blob !== undefined) init.body = JSON.stringify({ blob: options.blob });
  const reply = await fetch(`/api/deals${path}`, init).catch(() => {
    throw new RelayError("The relay can't be reached. Check your connection.");
  });
  if (!reply.ok)
    throw new RelayError(
      FRIENDLY[reply.status] ?? `The relay refused this step (HTTP ${reply.status}).`,
      reply.status,
    );
  return (await reply.json()) as T;
}

export const relay = {
  create: (blob: string) => call<{ id: string; writeKey: string; expiresAt: number }>("POST", "", { blob }),
  /** Leaves the messages out while the deal is still at step `after`, so waiting costs next to nothing. */
  read: (id: string, after: number) => call<DealState>("GET", `/${id}?after=${after}`),
  respond: (id: string, blob: string) => call<{ writeKey: string }>("POST", `/${id}/respond`, { blob }),
  result: (id: string, blob: string, writeKey: string) => call("POST", `/${id}/result`, { blob, writeKey }),
  confirm: (id: string, blob: string, writeKey: string) => call("POST", `/${id}/ranks`, { blob, writeKey }),
  remove: (id: string, writeKey: string) => call("DELETE", `/${id}`, { writeKey }),
};

const PREFIX = "checkmate.deal.";

/** Your half of a deal has to survive closing the tab, so it is kept on this device until the deal expires. */
export function saveDeal(deal: SavedDeal): void {
  localStorage.setItem(PREFIX + deal.id, JSON.stringify(deal));
}
export function forgetDeal(id: string): void {
  localStorage.removeItem(PREFIX + id);
}
export function loadDeal(id: string, now = Date.now() / 1000): SavedDeal | null {
  for (const name of Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))) {
    const deal = JSON.parse(localStorage.getItem(name) ?? "null") as SavedDeal | null;
    // Deals saved by the first version of the protocol have no seed and can't be continued.
    if (!deal?.secrets?.reveal?.seed || deal.expiresAt < now) localStorage.removeItem(name);
  }
  return JSON.parse(localStorage.getItem(PREFIX + id) ?? "null") as SavedDeal | null;
}
