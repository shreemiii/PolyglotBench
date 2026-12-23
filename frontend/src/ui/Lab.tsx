import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { analyzeText, exportAnalysis, getLeaderboard, getModels, getSubmissions, saveSubmissionFromAnalysis } from "../api/client";
import { download } from "../lib/download";
import type { AnalyzeRequest, AnalyzeResponse, LeaderboardResponse, ModelInfo, SubmissionResponse } from "../types/api";

const DEFAULT_BASELINE = "gpt-4o-mini";
const SLOW_START_MS = 4000;
// Keep in step with MAX_TEXT_LENGTH in backend/app/core/config.py.
const MAX_TEXT_LENGTH = 20000;
const EXAMPLES = [
  { label: "English", text: "Artificial intelligence is changing how people build software." },
  { label: "Hindi", text: "कृत्रिम बुद्धिमत्ता सॉफ्टवेयर बनाने के तरीके को बदल रही है।" },
  { label: "Arabic", text: "الذكاء الاصطناعي يغير طريقة بناء البرمجيات." },
];

const names = new Intl.DisplayNames(["en"], { type: "language", fallback: "code" });
function languageName(tag: string | undefined): string {
  try {
    return tag && tag !== "unknown" ? (names.of(tag) ?? tag) : "not sure";
  } catch {
    return tag ?? "not sure";
  }
}

const reason = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export default function Lab() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [waking, setWaking] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(EXAMPLES[1].text);
  const [chosen, setChosen] = useState<string[]>([]);
  const [baseline, setBaseline] = useState("");
  const [busy, setBusy] = useState<"" | "analyze" | "save" | "export">("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // Saving and exporting use the request behind the results on screen, so
  // editing the text afterwards cannot change what gets saved.
  const [done, setDone] = useState<{ request: AnalyzeRequest; result: AnalyzeResponse } | null>(null);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [recent, setRecent] = useState<SubmissionResponse[] | null>(null);

  const loadRecent = useCallback(() => {
    getSubmissions(8).then((response) => setRecent(response.submissions), () => setRecent([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const slow = setTimeout(() => setWaking(true), SLOW_START_MS);
    setOffline(null);
    getModels()
      .then((response) => {
        if (cancelled) return;
        setModels(response.models);
        setChosen(response.models.map((model) => model.id));
        setBaseline(response.models.find((model) => model.id === DEFAULT_BASELINE)?.id ?? response.models[0]?.id ?? "");
        loadRecent();
        getLeaderboard().then((ranking) => !cancelled && setBoard(ranking), () => undefined);
      })
      .catch((error: unknown) => !cancelled && setOffline(reason(error, "Could not load the models.")))
      .finally(() => {
        clearTimeout(slow);
        if (!cancelled) setWaking(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(slow);
    };
  }, [attempt, loadRecent]);

  async function run(kind: "analyze" | "save" | "export", work: () => Promise<void>, fallback: string) {
    setBusy(kind);
    setProblem(null);
    setSaved(null);
    try {
      await work();
    } catch (error) {
      setProblem(reason(error, fallback));
    } finally {
      setBusy("");
    }
  }

  function analyze(event: FormEvent) {
    event.preventDefault();
    const request: AnalyzeRequest = { text, model_ids: chosen, baseline_model_id: baseline || null };
    void run("analyze", async () => setDone({ request, result: await analyzeText(request) }), "The analysis failed.");
  }

  const ready = models.length > 0;
  const most = Math.max(1, ...(done?.result.analyses.map((item) => item.token_count) ?? []));

  return (
    <section className="wrap" id="lab">
      <header className="section-head">
        <h2>Compare models on your own text</h2>
        <p>The live lab counts your text with every tokenizer, picks out the language and scores each model against the one you choose.</p>
      </header>
      {!ready && !offline && (
        <p className="notice" role="status">
          {waking ? "Waking up the server. This can take about a minute after a quiet spell. Everything above works meanwhile." : "Connecting to the server…"}
        </p>
      )}
      {offline && (
        <p className="notice bad" role="alert">
          {offline} <button type="button" onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </p>
      )}

      <div className="lab">
        <form onSubmit={analyze} className="controls">
          <label htmlFor="lab-text">Text</label>
          <textarea id="lab-text" dir="auto" rows={6} maxLength={MAX_TEXT_LENGTH} value={text} onChange={(event) => setText(event.target.value)} />
          <div className="chips" role="group" aria-label="Examples">
            {EXAMPLES.map((example) => (
              <button key={example.label} type="button" onClick={() => setText(example.text)}>{example.label}</button>
            ))}
          </div>
          <fieldset disabled={!ready}>
            <legend>Models</legend>
            {models.map((model) => (
              <label key={model.id} className="check">
                <input
                  type="checkbox"
                  checked={chosen.includes(model.id)}
                  onChange={() => setChosen((current) => (current.includes(model.id) ? current.filter((id) => id !== model.id) : [...current, model.id]))}
                />
                {model.display_name} <small>{model.provider}</small>
              </label>
            ))}
          </fieldset>
          <label>
            Compare against
            <select disabled={!ready} value={baseline} onChange={(event) => setBaseline(event.target.value)}>
              {models.map((model) => (
                <option key={model.id} value={model.id}>{model.display_name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="button strong" disabled={!ready || busy === "analyze" || chosen.length === 0 || !text.trim()}>
            {busy === "analyze" ? "Counting…" : "Compare models"}
          </button>
        </form>

        <div className="results" aria-live="polite">
          {problem && <p className="notice bad" role="alert">{problem}</p>}
          {done ? (
            <>
              <p className="lead">
                Detected language: <b>{languageName(done.result.analyses[0]?.language_detected)}</b>
              </p>
              <ul className="bills">
                {done.result.analyses.map((item) => (
                  <li key={item.model_id} className={item.model_id === done.result.baseline_model_id ? "base" : ""}>
                    <span className="who">{item.display_name}</span>
                    <span className="track"><span style={{ width: `${(item.token_count / most) * 100}%` }} /></span>
                    <span className="sum"><b>{item.token_count.toLocaleString()}</b> tokens</span>
                    <span className="fine">
                      {item.token_multiplier.toFixed(2)}× the baseline, {item.fertility.toFixed(2)} tokens a word, fairness score {item.fairness_score.toFixed(0)} of 100
                    </span>
                  </li>
                ))}
              </ul>
              <div className="chips">
                {(["csv", "json"] as const).map((format) => (
                  <button key={format} type="button" disabled={busy !== ""} onClick={() => run("export", async () => download(await exportAnalysis(done.request, format), `polyglotbench_export.${format}`), "The export failed.")}>
                    Download {format.toUpperCase()}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy !== ""}
                  onClick={() =>
                    run("save", async () => {
                      const entry = await saveSubmissionFromAnalysis(done.request);
                      setSaved(`Saved as number ${entry.id}.`);
                      loadRecent();
                    }, "Saving failed.")
                  }
                >
                  {busy === "save" ? "Saving…" : "Save to the public list"}
                </button>
              </div>
              <p className="fine">{saved ?? "The public list shows the first 120 characters of your text."}</p>
            </>
          ) : (
            <p className="empty">Press Compare models and the counts appear here.</p>
          )}
        </div>
      </div>

      <div className="pair">
        <div>
          <h3>Fairness ranking</h3>
          {board ? (
            <>
              <ol className="board">
                {board.leaderboard.map((row) => (
                  <li key={row.model_id}>
                    <span>{row.display_name}</span> <b>{row.average_fairness_score.toFixed(1)}</b>
                  </li>
                ))}
              </ol>
              <p className="fine">
                Average over sample texts in {board.languages.length} languages, scored against {board.baseline_model_id}. 100 means no more tokens than that model.
                {board.unavailable_models.length > 0 && ` Not ranked because of a temporary error: ${board.unavailable_models.join(", ")}.`}
              </p>
            </>
          ) : (
            <p className="fine">Appears once the server is awake.</p>
          )}
        </div>
        <div>
          <h3>Recently saved</h3>
          {recent && recent.length > 0 ? (
            <ul className="recent">
              {recent.map((entry) => (
                <li key={entry.id}>
                  <q dir="auto">{entry.text_preview}</q>
                  <span>{languageName(entry.language_detected)}, up to {entry.max_token_multiplier.toFixed(2)}×</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">{recent ? "Nothing saved yet. Yours can be the first." : "Appears once the server is awake."}</p>
          )}
        </div>
      </div>
    </section>
  );
}
