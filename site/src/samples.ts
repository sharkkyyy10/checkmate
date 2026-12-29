import type { GoalId, Lang, Message } from "./engine/types.ts";

export interface SampleInfo {
  readonly id: string;
  readonly lang: Lang;
  readonly title: string;
  readonly summary: string;
  readonly goal: GoalId;
}

export interface Sample extends SampleInfo {
  readonly names: { readonly me: string; readonly them: string };
  readonly messages: readonly Message[];
  readonly annotations: ReadonlyArray<{ readonly message: number; readonly note: string }>;
}

async function load<T>(path: string): Promise<T> {
  const reply = await fetch(path);
  if (!reply.ok) throw new Error(`Could not load ${path} (HTTP ${reply.status})`);
  return (await reply.json()) as T;
}

export const loadSampleIndex = () => load<{ samples: SampleInfo[] }>("/samples/index.json");
export const loadSample = (id: string) => load<Sample>(`/samples/${encodeURIComponent(id)}.json`);
