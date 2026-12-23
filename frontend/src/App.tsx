import { useEffect, useMemo, useRef, useState } from "react";

import { cannotRead, countLanguages, ENGLISH, loadArticleOne, loadLanguages, multiplier, times, TOKENIZERS } from "./data/languages";
import type { ArticleOne, Language } from "./data/languages";
import Atlas from "./ui/Atlas";
import Change from "./ui/Change";
import Cost from "./ui/Cost";
import Finder from "./ui/Finder";
import Lab from "./ui/Lab";
import Split from "./ui/Split";
import Star from "./ui/Star";
import Tokenizers from "./ui/Tokenizers";

const PAPER = "https://arxiv.org/abs/2602.11174";
const CODE = "https://github.com/shreemiii/PolyglotBench";
const TOUR = ["mya", "hin", "arb", "amh", "tam", "jpn", "ell_monotonic", "kat", "div", "kor", "yor", "tha"];
const TOUR_MS = 4200;

function fromAddress(): { language: string | null; tokenizer: number } {
  const query = new URLSearchParams(window.location.search);
  return { language: query.get("language"), tokenizer: Math.max(0, TOKENIZERS.findIndex((t) => t.id === query.get("tokenizer"))) };
}

export default function App() {
  const start = useRef(fromAddress());
  const [languages, setLanguages] = useState<Language[] | null>(null);
  const [articles, setArticles] = useState<ArticleOne | null>(null);
  const [failed, setFailed] = useState(false);
  const [tokenizer, setTokenizer] = useState(start.current.tokenizer);
  const [selected, setSelected] = useState(start.current.language ?? TOUR[0]);
  const [touring, setTouring] = useState(start.current.language === null);

  useEffect(() => {
    loadLanguages().then(setLanguages, () => setFailed(true));
    loadArticleOne().then(setArticles, () => undefined);
  }, []);

  useEffect(() => {
    if (!touring || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(() => {
      if (window.scrollY < window.innerHeight * 0.6) {
        setSelected((current) => TOUR[(TOUR.indexOf(current) + 1) % TOUR.length]);
      }
    }, TOUR_MS);
    return () => clearInterval(timer);
  }, [touring]);

  useEffect(() => {
    if (!touring) {
      const query = new URLSearchParams({ language: selected, tokenizer: TOKENIZERS[tokenizer].id });
      window.history.replaceState(null, "", `?${query}${window.location.hash}`);
    }
  }, [touring, selected, tokenizer]);

  const english = useMemo(() => languages?.find((language) => language.id === ENGLISH), [languages]);
  const language = languages?.find((entry) => entry.id === selected) ?? languages?.find((entry) => entry.id === TOUR[0]);
  const dearer = useMemo(
    () => (languages && english ? languages.filter((entry) => entry.tokens[tokenizer] > english.tokens[tokenizer]).length : 0),
    [languages, english, tokenizer],
  );

  function choose(next: Language) {
    setTouring(false);
    setSelected(next.id);
  }
  function show(next: Language) {
    choose(next);
    document.getElementById("split")?.scrollIntoView();
  }
  function switchTokenizer(next: number) {
    setTouring(false);
    setTokenizer(next);
  }

  return (
    <>
      <a className="skip" href="#split">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <a href="#top" className="brand">
            <img src="/favicon.svg" alt="" width="30" height="30" /> PolyglotBench
          </a>
          <nav aria-label="Sections">
            <a href="#split">Split</a>
            <a href="#cost">Cost</a>
            <a href="#change">Progress</a>
            <a href="#atlas">Languages</a>
            <a href="#lab">Lab</a>
            <a href={PAPER} className="paper-link">Paper</a>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap">
            <div className="words">
              <h1>Same words, higher price</h1>
              <p className="intro">
                AI models read and charge by the token, and most tokenizers were built around English. Here is one document in {languages ? countLanguages(languages) : 439} languages, counted.
              </p>
              {failed && <p className="notice bad" role="alert">The language data could not load. Please reload the page.</p>}
              {languages && english && language && (
                <>
                  <Finder languages={languages} onPick={choose} label="Find your language" />
                  <Tokenizers value={tokenizer} onChange={switchTokenizer} />
                  <p className="fact">
                    On {TOKENIZERS[tokenizer].name}, <b>{dearer} of {languages.length - 1}</b> other translations need more tokens than the English one.
                    {language.id !== ENGLISH &&
                      (cannotRead(language, tokenizer)
                        ? ` It cannot read ${language.name}: dashed rays are lost text.`
                        : ` ${language.name} needs ${times(multiplier(language, english, tokenizer))}.`)}
                  </p>
                  <blockquote key={language.id} dir={language.rtl ? "rtl" : "ltr"} lang={language.tag}>
                    {articles?.[language.id]?.text ?? "\u00a0"}
                  </blockquote>
                </>
              )}
            </div>
            {languages && english && language ? (
              <Star languages={languages} english={english} tokenizer={tokenizer} selected={language} onSelect={choose} />
            ) : (
              <div className="star" />
            )}
          </div>
        </section>

        {languages && english && language && (
          <>
            <Split languages={languages} english={english} language={language} tokenizer={tokenizer} onLanguage={choose} onTokenizer={switchTokenizer} />
            <Cost languages={languages} english={english} />
            <Change languages={languages} english={english} onLanguage={show} />
            <Atlas languages={languages} english={english} onLanguage={show} />
          </>
        )}
        <Lab />

        <section className="paper" id="method">
          <div className="wrap method">
            <div>
              <h2>From a paper to a tool</h2>
              <p>
                PolyglotBench extends <a href={PAPER}>The Script Tax: Measuring Tokenization-Driven Efficiency and Latency Disparities in Multilingual Language Models</a>. The paper measures the gap. This site lets anyone see it in their own language.
              </p>
              <p><a className="button dark" href={PAPER}>Read the paper</a> <a className="button dark" href={CODE}>See the code</a></p>
            </div>
            <dl>
              <dt>The text</dt>
              <dd>The thirty articles of the Universal Declaration of Human Rights, from the Unicode Consortium's collection of translations. Twelve languages appear in two scripts, such as Serbian in Cyrillic and Latin, so there are more translations than languages. Translations differ in length and style, so part of each gap comes from wording.</dd>
              <dt>The number</dt>
              <dd>Tokens in a language divided by tokens in English, on the same tokenizer. Token counts are measured. Cost is worked out from them.</dd>
              <dt>The fairness score</dt>
              <dd>Used in the lab: 100 divided by a model's tokens relative to the model you compare against, capped at 100.</dd>
              <dt>The catch</dt>
              <dd>Older tokenizers replace words they do not know with one "unknown" token. That looks cheap but loses the text, so those languages are marked "can't read it".</dd>
            </dl>
          </div>
        </section>
      </main>
      <footer className="wrap foot">
        <p>PolyglotBench by Shreem Dixit</p>
        <p><a href={CODE}>GitHub</a> <a href="https://polyglotbench-api.onrender.com/docs">API</a> <a href={PAPER}>Paper</a></p>
      </footer>
    </>
  );
}
