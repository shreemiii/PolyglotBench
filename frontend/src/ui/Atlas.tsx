import { Fragment, useMemo, useState } from "react";

import { cannotRead, countLanguages, csv, multiplier, times, TOKENIZERS } from "../data/languages";
import type { Language } from "../data/languages";
import { download } from "../lib/download";
import { match } from "./Finder";

type AtlasProps = { languages: Language[]; english: Language; onLanguage: (language: Language) => void };
type Sort = { by: "name" | number; down: boolean };

const PAGE = 15;

export default function Atlas({ languages, english, onLanguage }: AtlasProps) {
  const [query, setQuery] = useState("");
  const [script, setScript] = useState("");
  const [sort, setSort] = useState<Sort>({ by: 0, down: true });
  const [shown, setShown] = useState(PAGE);

  const scripts = useMemo(() => [...new Set(languages.map((language) => language.script))].sort(), [languages]);
  const rows = useMemo(() => {
    const found = (query.trim() ? match(languages, query) : languages).filter((language) => !script || language.script === script);
    const { by, down } = sort;
    return [...found].sort((a, b) => {
      const order = by === "name" ? a.name.localeCompare(b.name) : a.tokens[by] - b.tokens[by];
      return down ? -order : order;
    });
  }, [languages, query, script, sort]);

  const header = (by: Sort["by"], label: string) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.down ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => setSort((current) => ({ by, down: current.by === by ? !current.down : by !== "name" }))}>
        {label}
        <span aria-hidden="true">{sort.by === by ? (sort.down ? " ↓" : " ↑") : ""}</span>
      </button>
    </th>
  );

  return (
    <section className="wrap" id="atlas">
      <header className="section-head">
        <h2>All {countLanguages(languages)} languages</h2>
        <p>{languages.length} translations, because some languages use two scripts. Tokens for the same thirty articles, compared with English on the same tokenizer. Press a row to see how it splits.</p>
      </header>
      <div className="bar">
        <input type="search" aria-label="Search languages" placeholder="Search languages" value={query} onChange={(event) => { setQuery(event.target.value); setShown(PAGE); }} />
        <select aria-label="Script" value={script} onChange={(event) => { setScript(event.target.value); setShown(PAGE); }}>
          <option value="">Every script</option>
          {scripts.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button type="button" className="button" onClick={() => download(new Blob([csv(rows, english)], { type: "text/csv" }), "polyglotbench-languages.csv")}>
          Download CSV
        </button>
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label="Languages table">
        <table className="atlas">
          <thead>
            <tr>
              {header("name", "Language")}
              <th scope="col">Script</th>
              {TOKENIZERS.map((tokenizer, index) => (
                <Fragment key={tokenizer.id}>{header(index, tokenizer.name)}</Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((language) => (
              <tr key={language.id} onClick={() => onLanguage(language)}>
                <th scope="row">
                  <button type="button">{language.name}</button>
                </th>
                <td>{language.script}</td>
                {TOKENIZERS.map((tokenizer, index) => {
                  const value = multiplier(language, english, index);
                  const lost = cannotRead(language, index);
                  return (
                    <td key={tokenizer.id} className="number">
                      {lost ? (
                        <span className="lost" title={`Reads as "unknown", so the count of ${times(value)} means lost text`}>can't read it</span>
                      ) : (
                        <>
                          <i style={{ width: `${Math.min(100, (Math.log2(Math.max(1, value)) / Math.log2(20)) * 100)}%` }} />
                          {value.toFixed(2)}×
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="fine">No language matches. Try another name or script.</p>}
      </div>
      <p className="more">
        Showing {Math.min(shown, rows.length)} of {rows.length}
        {shown < rows.length && (
          <button type="button" className="button" onClick={() => setShown((count) => count + 45)}>
            Show more
          </button>
        )}
      </p>
    </section>
  );
}
