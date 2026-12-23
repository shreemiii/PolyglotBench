import { useEffect, useMemo, useState } from "react";

import { cannotRead, loadArticleOne, TOKENIZERS, unread } from "../data/languages";
import type { ArticleOne, Language } from "../data/languages";
import { loadSplitter, total } from "../lib/split";
import type { Splitter } from "../lib/split";
import Finder from "./Finder";
import Pieces from "./Pieces";
import Tokenizers from "./Tokenizers";

type SplitProps = {
  languages: Language[];
  english: Language;
  language: Language;
  tokenizer: number;
  onLanguage: (language: Language) => void;
  onTokenizer: (tokenizer: number) => void;
};

const MAX_LENGTH = 5000;

export default function Split({ languages, english, language, tokenizer, onLanguage, onTokenizer }: SplitProps) {
  const [articles, setArticles] = useState<ArticleOne | null>(null);
  const [failed, setFailed] = useState(false);
  const [own, setOwn] = useState("");
  const [splitters, setSplitters] = useState<Record<number, Splitter>>({});
  const gpt = tokenizer < 2 ? tokenizer : 0;

  useEffect(() => {
    loadArticleOne().then(setArticles, () => setFailed(true));
  }, []);

  function prepare(index: number) {
    if (!splitters[index]) {
      loadSplitter(index === 0 ? "gpt-4o" : "gpt-4").then(
        (splitter) => setSplitters((current) => ({ ...current, [index]: splitter })),
        () => setFailed(true),
      );
    }
  }

  const ownGroups = useMemo(() => (own && splitters[gpt] ? splitters[gpt](own) : null), [own, splitters, gpt]);
  const compared = language.id === english.id ? languages.find((l) => l.id === "hin") ?? language : language;
  const sides = [english, compared];
  const lost = cannotRead(compared, tokenizer);

  return (
    <section className="paper" id="split">
      <div className="wrap">
        <header className="section-head">
          <h2>See where it splits</h2>
          <p>Article 1 of the Universal Declaration of Human Rights. Each box is one piece. A small number means the characters inside took that many tokens.</p>
        </header>
        <div className="bar">
          <Tokenizers value={tokenizer} onChange={onTokenizer} />
          <Finder languages={languages} onPick={onLanguage} label="Change language" />
        </div>

        {failed && <p className="notice bad" role="alert">Part of this page could not load. Please reload it.</p>}
        <div className="versus">
          {sides.map((side) => {
            const article = articles?.[side.id];
            const groups = article?.split[tokenizer];
            return (
              <article key={side.id}>
                <h3>
                  {side.name}
                  <b>{groups ? total(groups) : "…"} <small>tokens</small></b>
                </h3>
                {article && groups ? <Pieces text={article.text} groups={groups} rtl={side.rtl} tag={side.tag} /> : <p className="pieces loading" />}
              </article>
            );
          })}
        </div>
        {lost && (
          <p className="notice bad">
            {TOKENIZERS[tokenizer].name} cannot read {Math.round(unread(compared, tokenizer) * 100)}% of its {compared.name} tokens. It replaces those words with "unknown", so a low count here is lost text, not a saving.
          </p>
        )}

        <div className="own">
          <div>
            <label htmlFor="own">Now try your own words</label>
            <textarea
              id="own"
              dir="auto"
              rows={5}
              maxLength={MAX_LENGTH}
              value={own}
              placeholder="Type in any language"
              onFocus={() => prepare(gpt)}
              onChange={(event) => {
                prepare(gpt);
                setOwn(event.target.value);
              }}
            />
            <p className="fine">Split in this browser tab as you type. Nothing is sent anywhere.</p>
          </div>
          <div aria-live="polite">
            <Tokenizers
              value={gpt}
              only={[0, 1]}
              onChange={(index) => {
                prepare(index);
                onTokenizer(index);
              }}
            />
            {ownGroups ? (
              <>
                <p className="count">
                  <b>{total(ownGroups).toLocaleString()}</b> tokens for {Array.from(own).length.toLocaleString()} characters
                </p>
                <Pieces text={own} groups={ownGroups} />
              </>
            ) : (
              <p className="fine">{own ? "Loading the tokenizer…" : "The pieces appear here."}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
