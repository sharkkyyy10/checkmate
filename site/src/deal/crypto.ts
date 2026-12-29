import { fromBase64Url, toBase64Url, utf8 } from "./bytes.ts";

const IV_BYTES = 12;

/** The key travels only in the link fragment, which browsers never send to a server. */
export function newKey(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function importKey(key: string): Promise<CryptoKey> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = fromBase64Url(key);
  } catch {
    throw new Error("The key in this link is damaged. Ask for the link again.");
  }
  if (raw.length !== 32) throw new Error("The key in this link is damaged. Ask for the link again.");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** `context` ties a message to its step and to everything sent before it, so the relay can't swap messages. */
export async function seal(key: string, context: string, plain: Uint8Array<ArrayBuffer>): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const secret = await importKey(key);
  const box = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8(context) },
    secret,
    plain,
  );
  const out = new Uint8Array(IV_BYTES + box.byteLength);
  out.set(iv);
  out.set(new Uint8Array(box), IV_BYTES);
  return toBase64Url(out);
}

export async function open(key: string, context: string, blob: string): Promise<Uint8Array<ArrayBuffer>> {
  const secret = await importKey(key);
  try {
    const bytes = fromBase64Url(blob);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, IV_BYTES), additionalData: utf8(context) },
      secret,
      bytes.slice(IV_BYTES),
    );
    return new Uint8Array(plain);
  } catch {
    throw new Error("This message was changed on the way or belongs to another deal, so it was not opened.");
  }
}
