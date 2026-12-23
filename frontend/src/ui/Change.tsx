import { useState } from "react";

import { multiplier, times } from "../data/languages";
import type { Language } from "../data/languages";

type ChangeProps = { languages: Language[]; english: Language; onLanguage: (language: Language) => void };

const SHOWN = ["mya", "lao", "hye", "kat", "tel", "tam", "khm", "guj", "amh", "ben", "hin", "ell_monotonic", "arb", "div"];

export default function Change({ languages, english, onLanguage }: ChangeProps) {
  const [active, setActive] = useState<string | null>(null);
  const rows = SHOWN.map((id) => languages.find((language) => language.id === id))
    .filter((language): language is Language => language !== undefined)
    .map((language) => ({ language, before: multiplier(language, english, 1), after: multiplier(language, english, 0) }))
    .sort((a, b) => b.before - b.after - (a.before - a.after));
  const top = 20;
  const at = (value: number) => `${((value - 1) / (top - 1)) * 100}%`;

  return (
    <section className="paper" id="change">
      <div className="wrap">
        <header className="section-head">
          <h2>A better tokenizer closes the gap</h2>
          <p>
            Much of the gap is a design choice. From GPT-4 to GPT-4o, Armenian fell from {times(rows.find((r) => r.language.id === "hye")?.before ?? 0)} to{" "}
            {times(rows.find((r) => r.language.id === "hye")?.after ?? 0)}. Dhivehi, the language of the Maldives, did not move.
          </p>
        </header>
        <p className="key">
          <span className="dot before" /> GPT-4 <span className="dot after" /> GPT-4o <em>Tokens compared with English</em>
        </p>
        <div className="change">
          <div className="axis" aria-hidden="true">
            {[1, 5, 10, 15, 20].map((tick) => (
              <span key={tick} style={{ left: at(tick) }}>{tick}×</span>
            ))}
          </div>
          <ul>
            {rows.map(({ language, before, after }) => (
              <li key={language.id}>
                <button type="button" onClick={() => onLanguage(language)} onPointerEnter={() => setActive(language.id)} onPointerLeave={() => setActive(null)} aria-label={`${language.name}: ${times(before)} on GPT-4, ${times(after)} on GPT-4o. Show how it splits.`}>
                  <span className="who">{language.name}</span>
                  <span className="lane">
                    <i style={{ left: at(after), width: `${(Math.max(0, before - after) / (top - 1)) * 100}%` }} />
                    <span className="dot before" style={{ left: at(before) }} />
                    <span className="dot after" style={{ left: at(after) }} />
                    {active === language.id && (
                      <span className="tip" style={{ left: at((before + after) / 2) }}>
                        {times(before)} to {times(after)}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
