import type { Group } from "../data/languages";

type Ranks = readonly (string | readonly number[] | undefined)[];
export type Splitter = (text: string) => Group[];

const encoder = new TextEncoder();

/** Turn token sizes in bytes into groups that end on a whole character. */
export function group(text: string, sizes: number[]): Group[] {
  const characters = new Map<number, number>();
  let position = 0;
  let count = 0;
  for (const character of text) {
    position += encoder.encode(character).length;
    characters.set(position, ++count);
  }
  const groups: Group[] = [];
  let done = 0;
  let tokens = 0;
  let end = 0;
  for (const size of sizes) {
    end += size;
    tokens += 1;
    const at = characters.get(end);
    if (at !== undefined) {
      groups.push([at - done, tokens]);
      done = at;
      tokens = 0;
    }
  }
  return groups;
}

/** Load a GPT tokenizer into the browser. Each is about 1 MB, so only on demand. */
export async function loadSplitter(tokenizer: "gpt-4o" | "gpt-4"): Promise<Splitter> {
  const [encoding, ranks] =
    tokenizer === "gpt-4o"
      ? await Promise.all([import("gpt-tokenizer/encoding/o200k_base"), import("gpt-tokenizer/bpeRanks/o200k_base")])
      : await Promise.all([import("gpt-tokenizer/encoding/cl100k_base"), import("gpt-tokenizer/bpeRanks/cl100k_base")]);
  const table = ranks.default as unknown as Ranks;
  return (text) => {
    // Text such as "<|endoftext|>" is counted as ordinary text.
    const tokens = encoding.encode(text, { disallowedSpecial: new Set<string>() });
    return group(
      text,
      tokens.map((token) => {
        const piece = table[token];
        return typeof piece === "string" ? encoder.encode(piece).length : (piece?.length ?? 0);
      }),
    );
  };
}

export const total = (groups: Group[]) => groups.reduce((sum, [, tokens]) => sum + tokens, 0);
