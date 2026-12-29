import type { Lang, Message } from "../engine/types.ts";
import type { Endpoint } from "./endpoint.ts";

const TIMEOUT_MS = 30_000;
const VOICE_SAMPLES = 3;
const LANGUAGE: Record<Lang, string> = { en: "English", fr: "French" };

/** Only the draft and up to three of the user's own messages are sent: never the other person's words. */
export function buildRequest(endpoint: Endpoint, draft: string, messages: readonly Message[], lang: Lang) {
  const voice = messages
    .filter((m) => m.speaker === "me")
    .slice(-VOICE_SAMPLES)
    .map((m) => `- ${m.text}`)
    .join("\n");
  return {
    model: endpoint.model,
    temperature: 0.4,
    messages: [
      {
        role: "system",
        content: `Rephrase the draft message in ${LANGUAGE[lang]} so it sounds like the writer. Keep its meaning, every fact, every amount and date, and every [placeholder] exactly. Don't add promises, blame, pressure or guilt. Answer with the message only.`,
      },
      { role: "user", content: `How the writer sounds:\n${voice || "- (no samples)"}\n\nDraft:\n${draft}` },
    ],
  };
}

export function readReply(body: unknown): string | null {
  const content = (body as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices?.[0]
    ?.message?.content;
  if (typeof content !== "string") return null;
  const text = content.trim().replace(/^["“«]\s*|\s*["”»]$/g, "");
  return text && text.length <= 2000 ? text : null;
}

/** Placeholders the rephrased text lost; the user should see them before using it. */
export function lostPlaceholders(draft: string, reply: string): string[] {
  return (draft.match(/\[[^\][]+\]/g) ?? []).filter((p) => !reply.includes(p));
}

export async function rephrase(
  endpoint: Endpoint,
  draft: string,
  messages: readonly Message[],
  lang: Lang,
): Promise<string> {
  const reply = await fetch(endpoint.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(endpoint.key ? { authorization: `Bearer ${endpoint.key}` } : {}),
    },
    body: JSON.stringify(buildRequest(endpoint, draft, messages, lang)),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    referrerPolicy: "no-referrer",
    credentials: "omit",
  }).catch((error: Error) => {
    throw new Error(
      error.name === "TimeoutError"
        ? "Your endpoint took longer than 30 seconds."
        : "Your endpoint could not be reached.",
    );
  });
  if (!reply.ok) throw new Error(`Your endpoint answered with HTTP ${reply.status}.`);
  const text = readReply(await reply.json().catch(() => null));
  if (!text) throw new Error("Your endpoint answered in a format Checkmate can't read.");
  return text;
}
