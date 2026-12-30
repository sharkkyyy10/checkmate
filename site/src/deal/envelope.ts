import { join, utf8 } from "./bytes.ts";

/** Every message is padded to one of these sizes, so its length says little about the deal inside. */
export const SIZES = [4096, 16_384, 73_600, 180_000, 393_000] as const;

/** Layout: header length, body length, JSON header, raw body, zeros. */
export function pack(header: unknown, body: Uint8Array = new Uint8Array(0)): Uint8Array<ArrayBuffer> {
  const head = utf8(JSON.stringify(header));
  const lengths = new Uint8Array(8);
  const view = new DataView(lengths.buffer);
  view.setUint32(0, head.length);
  view.setUint32(4, body.length);
  const used = 8 + head.length + body.length;
  const size = SIZES.find((s) => s >= used);
  if (!size) throw new Error("This deal is too large to send. Use fewer values.");
  return join([lengths, head, body, new Uint8Array(size - used)]);
}

export function unpack(data: Uint8Array<ArrayBuffer>): { header: Record<string, unknown>; body: Uint8Array } {
  try {
    const view = new DataView(data.buffer);
    const [head, body] = [view.getUint32(0), view.getUint32(4)];
    if (8 + head + body > data.length) throw new Error();
    const header: unknown = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + head)));
    if (typeof header !== "object" || header === null) throw new Error();
    return { header: header as Record<string, unknown>, body: data.slice(8 + head, 8 + head + body) };
  } catch {
    throw new Error("The other side sent a message Checkmate can't read.");
  }
}
