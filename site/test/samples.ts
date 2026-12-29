import { readFileSync } from "node:fs";
import type { Sample, SampleInfo } from "../src/samples.ts";

const read = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../public/samples/${name}.json`, import.meta.url), "utf8")) as T;

export const SAMPLE_INDEX = read<{ samples: SampleInfo[] }>("index").samples;
export const SAMPLES = SAMPLE_INDEX.map(({ id }) => read<Sample>(id));
