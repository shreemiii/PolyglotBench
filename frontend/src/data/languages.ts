/** One translation. Twelve languages have two, in different scripts. */
export type Language = {
  id: string;
  /** The language, shared by its translations in different scripts. */
  iso: string;
  tag: string;
  name: string;
  common: boolean;
  script: string;
  rtl: boolean;
  words: number;
  chars: number;
  /** Tokens for the thirty articles, in the order of TOKENIZERS. */
  tokens: number[];
  /** Share of mBERT and XLM-R tokens that are the "unknown" token. */
  unread: number[];
};

/** Characters covered, then the tokens they take. */
export type Group = [characters: number, tokens: number];
export type ArticleOne = Record<string, { text: string; split: Group[][] }>;

export const TOKENIZERS = [
  { id: "gpt-4o", name: "GPT-4o", about: "Also used by GPT-4o mini" },
  { id: "gpt-4", name: "GPT-4", about: "The tokenizer before GPT-4o" },
  { id: "mbert", name: "mBERT", about: "BERT multilingual, 2018" },
  { id: "xlm-r", name: "XLM-R", about: "XLM-RoBERTa, 2019" },
] as const;

export const ENGLISH = "eng";
const UNREADABLE = 0.2;

async function load<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Could not load ${path}`);
  }
  return (await response.json()) as T;
}

export const loadLanguages = () => load<Language[]>("/data/languages.json");

let articleOne: Promise<ArticleOne> | null = null;
/** Two parts of the page show Article 1, so it is loaded once. */
export function loadArticleOne(): Promise<ArticleOne> {
  articleOne ??= load<ArticleOne>("/data/article-one.json");
  return articleOne;
}

export const countLanguages = (list: Language[]) => new Set(list.map((entry) => entry.iso)).size;

export function multiplier(language: Language, english: Language, tokenizer: number): number {
  return language.tokens[tokenizer] / english.tokens[tokenizer];
}

/** Share of the text this tokenizer replaces with "unknown". Always 0 for GPT models. */
export function unread(language: Language, tokenizer: number): number {
  return tokenizer < 2 ? 0 : language.unread[tokenizer - 2];
}

/** When much of a text is unknown, a low count means lost words, not efficiency. */
export function cannotRead(language: Language, tokenizer: number): boolean {
  return unread(language, tokenizer) >= UNREADABLE;
}

export function times(value: number): string {
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)}×`;
}

export function csv(languages: Language[], english: Language): string {
  const quote = (text: string) => (/[",]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
  const head = ["language", "tag", "script", "words", "characters"].concat(
    TOKENIZERS.flatMap((t) => [`${t.id}_tokens`, `${t.id}_vs_english`]),
    ["mbert_unknown_share", "xlm-r_unknown_share"],
  );
  const rows = languages.map((l) =>
    [quote(l.name), l.tag, quote(l.script), l.words, l.chars]
      .concat(TOKENIZERS.flatMap((_, i) => [l.tokens[i], Number(multiplier(l, english, i).toFixed(3))]), l.unread)
      .join(","),
  );
  return [head.join(","), ...rows].join("\n") + "\n";
}
