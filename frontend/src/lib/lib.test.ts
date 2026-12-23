import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { cannotRead, countLanguages, csv, multiplier } from "../data/languages";
import type { ArticleOne, Language } from "../data/languages";
import { match } from "../ui/Finder";
import { monthlyCost, windowInEnglishWords } from "./cost";
import { loadSplitter, total } from "./split";
import { arrange, nearest, reach } from "./star";

const read = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, "utf8"));
const languages: Language[] = read("languages");
const articles: ArticleOne = read("article-one");
const get = (id: string) => languages.find((language) => language.id === id)!;
const english = get("eng");

describe("language data", () => {
  it("counts a language once when it has two scripts", () => {
    expect(languages.length).toBe(451);
    expect(countLanguages(languages)).toBe(439);
  });

  it("has one Article 1 for every language, cut into pieces that cover all of it", () => {
    expect(Object.keys(articles).length).toBe(languages.length);
    for (const language of languages) {
      const { text, split } = articles[language.id];
      expect(split.length).toBe(4);
      for (const groups of split) {
        expect(groups.reduce((sum, [size]) => sum + size, 0), language.name).toBe(Array.from(text).length);
      }
    }
  });

  it("marks languages a tokenizer cannot read, and never a GPT one", () => {
    expect(cannotRead(get("amh"), 2)).toBe(true);
    expect(cannotRead(get("hin"), 2)).toBe(false);
    expect(languages.some((language) => cannotRead(language, 0) || cannotRead(language, 1))).toBe(false);
  });

  it("writes a CSV with one full row for each language", () => {
    const lines = csv([english, get("arb")], english).trim().split("\n");
    expect(lines.length).toBe(3);
    expect(lines[1].startsWith("English,en,Latin,1361,6916,1524,1,")).toBe(true);
    expect(lines[2].split(",").length).toBe(lines[0].split(",").length);
  });
});

describe("browser tokenizers", () => {
  it.each([["gpt-4o", 0], ["gpt-4", 1]] as const)("%s cuts every language exactly as tiktoken does", async (name, index) => {
    const split = await loadSplitter(name);
    for (const language of languages) {
      const { text, split: expected } = articles[language.id];
      expect(split(text), language.name).toEqual(expected[index]);
    }
  }, 60_000);

  it("treats special markers as ordinary text and survives emoji", async () => {
    const split = await loadSplitter("gpt-4o");
    expect(total(split("<|endoftext|>"))).toBeGreaterThan(1);
    expect(split("👩‍🚀 ok").reduce((sum, [size]) => sum + size, 0)).toBe(Array.from("👩‍🚀 ok").length);
    expect(split("")).toEqual([]);
  });
});

describe("cost", () => {
  it("prices a workload and shrinks the window by the same factor", () => {
    expect(monthlyCost({ messages: 1_000_000, words: 100, price: 2.5 }, 1.2, 2)).toBeCloseTo(600);
    expect(windowInEnglishWords(128_000, 1.28, 2)).toBeCloseTo(50_000);
  });
});

describe("star", () => {
  const { rays, arcs } = arrange(languages, english);
  it("gives every language one ray and closes the circle", () => {
    expect(new Set(rays.map((ray) => ray.language.id)).size).toBe(languages.length);
    expect(rays.reduce((sum, ray) => sum + ray.width, 0)).toBeCloseTo(Math.PI * 2);
    expect(arcs.length).toBe(new Set(languages.map((language) => language.script)).size);
  });
  it("finds the ray under a pointer at any turn", () => {
    for (const index of [0, 100, 355, 400, rays.length - 1]) {
      expect(nearest(rays, rays[index].angle)).toBe(index);
      expect(nearest(rays, rays[index].angle - Math.PI * 2)).toBe(index);
    }
  });
  it("is longer for more tokens", () => {
    expect(reach(2)).toBeGreaterThan(reach(1));
    expect(reach(multiplier(get("div"), english, 0))).toBeLessThanOrEqual(1);
  });
});

describe("finding a language", () => {
  it("ignores accents and case, and understands tags and scripts", () => {
    expect(match(languages, "HINDI")[0].id).toBe("hin");
    expect(match(languages, "ta")[0].id).toBe("tam");
    expect(match(languages, "cyrillic").length).toBeGreaterThan(20);
    expect(match(languages, "zzzz")).toEqual([]);
  });
});
