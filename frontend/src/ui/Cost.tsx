import { useState } from "react";

import { multiplier, times } from "../data/languages";
import type { Language } from "../data/languages";
import { compact, dollars, monthlyCost, windowInEnglishWords } from "../lib/cost";
import Finder from "./Finder";

type CostProps = { languages: Language[]; english: Language };

const START = ["spa", "hin", "arb", "jpn", "tam", "mya"];
// Prices stored in backend/app/core/model_registry.py, per million input tokens.
const PRICES = [
  { name: "GPT-4o", price: 2.5 },
  { name: "GPT-4o mini", price: 0.15 },
];
const WINDOW = 128_000;

export default function Cost({ languages, english }: CostProps) {
  const [exponent, setExponent] = useState(6);
  const [words, setWords] = useState(400);
  const [price, setPrice] = useState(2.5);
  const [picked, setPicked] = useState(START);

  const messages = Number((10 ** exponent).toPrecision(2));
  const perWord = english.tokens[0] / english.words;
  const rows = picked
    .map((id) => languages.find((language) => language.id === id))
    .filter((language): language is Language => language !== undefined)
    .concat(english)
    .map((language) => {
      const factor = multiplier(language, english, 0);
      return { language, factor, cost: monthlyCost({ messages, words, price }, perWord, factor), room: windowInEnglishWords(WINDOW, perWord, factor) };
    })
    .sort((a, b) => a.cost - b.cost);
  const most = Math.max(...rows.map((row) => row.cost), 0.0001);
  const base = rows.find((row) => row.language.id === english.id)?.cost ?? 0;
  const worst = rows[rows.length - 1];

  return (
    <section className="wrap" id="cost">
      <header className="section-head">
        <h2>What it adds to the bill</h2>
        <p>A support bot, a search tool or a tutor pays for every token it reads. Set your traffic and see the same workload priced in each language on GPT-4o's tokenizer.</p>
      </header>
      <div className="cost">
        <form className="controls" onSubmit={(event) => event.preventDefault()}>
          <label>
            Messages a month <output>{compact(messages)}</output>
            <input type="range" min={3} max={9} step={0.1} value={exponent} aria-valuetext={messages.toLocaleString()} onChange={(event) => setExponent(Number(event.target.value))} />
          </label>
          <label>
            Words in each, as English <output>{words.toLocaleString()}</output>
            <input type="range" min={50} max={4000} step={50} value={words} onChange={(event) => setWords(Number(event.target.value))} />
          </label>
          <label>
            Price for a million input tokens
            <span className="money">
              $<input type="number" min={0} step="any" value={price} onChange={(event) => setPrice(Math.max(0, Number(event.target.value) || 0))} />
            </span>
          </label>
          <div className="segments" role="group" aria-label="Price presets">
            {PRICES.map((preset) => (
              <button key={preset.name} type="button" aria-pressed={price === preset.price} onClick={() => setPrice(preset.price)}>
                {preset.name}
              </button>
            ))}
          </div>
          <Finder languages={languages} label="Add a language" onPick={(language) => setPicked((current) => (current.includes(language.id) || language.id === english.id ? current : [...current, language.id]))} />
          <p className="fine">Input tokens only. Prices are the ones stored in this project, so check your provider's current price list.</p>
        </form>

        <div>
          {worst && worst.cost > base && (
            <p className="lead">
              Serving {worst.language.name} instead of English adds <b>{dollars((worst.cost - base) * 12)}</b> a year.
            </p>
          )}
          <ul className="bills">
            {rows.map(({ language, factor, cost, room }) => (
              <li key={language.id} className={language.id === english.id ? "base" : ""}>
                <span className="who">
                  {language.name}
                  {language.id !== english.id && (
                    <button type="button" aria-label={`Remove ${language.name}`} onClick={() => setPicked((current) => current.filter((id) => id !== language.id))}>
                      ×
                    </button>
                  )}
                </span>
                <span className="track">
                  <span style={{ width: `${(cost / most) * 100}%` }} />
                </span>
                <span className="sum">
                  <b>{dollars(cost)}</b> a month
                </span>
                <span className="fine">
                  {language.id === english.id ? "The baseline." : `${times(factor)} the tokens.`} A 128,000-token window holds about {compact(room)} English words' worth.
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
