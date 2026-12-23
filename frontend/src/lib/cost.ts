export type Workload = { messages: number; words: number; price: number };

/** Monthly input cost in US dollars for a workload written in one language. */
export function monthlyCost(work: Workload, tokensPerEnglishWord: number, multiplier: number): number {
  return (work.messages * work.words * tokensPerEnglishWord * multiplier * work.price) / 1_000_000;
}

/** How much of an English text fits in the same window, in English words. */
export function windowInEnglishWords(windowTokens: number, tokensPerEnglishWord: number, multiplier: number): number {
  return windowTokens / (tokensPerEnglishWord * multiplier);
}

export function dollars(value: number): string {
  const digits = value >= 100 ? 0 : 2;
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function compact(value: number): string {
  return value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
}
