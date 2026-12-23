import type { Language } from "../data/languages";

/** One character that stands for each script around the ring. */
export const GLYPHS: Record<string, string> = {
  Latin: "Aa", Cyrillic: "Ж", Arabic: "ع", Devanagari: "अ", Han: "字", Myanmar: "မ", Hangul: "한", Ethiopic: "አ", Tibetan: "ཀ", Hebrew: "ש",
  Armenian: "Ա", Bengali: "ব", Georgian: "ქ", Greek: "Ω", Gujarati: "ગ", Japanese: "の", Kannada: "ಕ", Khmer: "ក", Lao: "ລ", Malayalam: "മ",
  Gurmukhi: "ਪ", Sinhala: "ස", Tamil: "த", Telugu: "త", Thai: "ก", Thaana: "ހ", Cherokee: "Ꮳ", Tifinagh: "ⵣ", Yi: "ꆈ", Syriac: "ܐ",
};

export type Ray = { language: Language; angle: number; width: number };
export type Arc = { script: string; angle: number; count: number };

export const MAX_MULTIPLIER = 20;

/** Rays grouped by script. Rare scripts get more room, or Latin would hide them. */
export function arrange(languages: Language[], english: Language): { rays: Ray[]; arcs: Arc[] } {
  const scripts = new Map<string, Language[]>();
  for (const language of languages) {
    scripts.set(language.script, [...(scripts.get(language.script) ?? []), language]);
  }
  const ordered = [...scripts].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const room = (count: number) => (count > 100 ? 1 : count > 2 ? 3 : 6);
  const whole = ordered.reduce((sum, [, list]) => sum + list.length * room(list.length), 0);
  const rays: Ray[] = [];
  const arcs: Arc[] = [];
  let used = 0;
  for (const [script, list] of ordered) {
    const width = (room(list.length) / whole) * Math.PI * 2;
    const start = used;
    list.sort((a, b) => a.tokens[0] / english.tokens[0] - b.tokens[0] / english.tokens[0]);
    for (const language of list) {
      rays.push({ language, angle: used + width / 2, width });
      used += width;
    }
    arcs.push({ script, angle: (start + used) / 2, count: list.length });
  }
  return { rays, arcs };
}

/** Distance from the center, from 0 to 1. Each doubling is one equal step. */
export function reach(multiplier: number): number {
  const ring = 0.42;
  if (multiplier < 1) {
    return Math.max(0.33, ring + Math.log2(multiplier) * 0.036);
  }
  return ring + (1 - ring) * Math.min(1, Math.log2(multiplier) / Math.log2(MAX_MULTIPLIER));
}

export function nearest(rays: Ray[], angle: number): number {
  const turn = Math.PI * 2;
  const wanted = ((angle % turn) + turn) % turn;
  let low = 0;
  let high = rays.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (rays[middle].angle + rays[middle].width / 2 < wanted) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
