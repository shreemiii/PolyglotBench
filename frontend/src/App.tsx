import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import {
  analyzeText,
  exportAnalysis,
  getLeaderboard,
  getModels,
  saveSubmissionFromAnalysis,
} from "./api/client";
import LeaderboardTable from "./components/LeaderboardTable";
import MetricCard from "./components/MetricCard";
import MetricExplainer from "./components/MetricExplainer";
import ModelSelector from "./components/ModelSelector";
import ResultsTable from "./components/ResultsTable";
import SubmissionsPanel from "./components/SubmissionsPanel";
import TextInputPanel from "./components/TextInputPanel";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  LeaderboardResponse,
  ModelInfo,
} from "./types/api";

// The chart library is large, so load it only when there are results to draw.
const ResultsCharts = lazy(() => import("./components/ResultsCharts"));

const DEFAULT_MODEL = "gpt-4o-mini";
const SLOW_START_MS = 4000;

function chooseDefaultModel(models: ModelInfo[]): string {
  if (models.some((model) => model.id === DEFAULT_MODEL)) {
    return DEFAULT_MODEL;
  }
  return models[0]?.id ?? "";
}

export default function App() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [serverWaking, setServerWaking] = useState(false);
  const [connectAttempt, setConnectAttempt] = useState(0);

  const [text, setText] = useState(
    "Artificial intelligence is changing how people build software."
  );
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>([]);
  const [baselineModelId, setBaselineModelId] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  // The request behind the results on screen. Saving and exporting use this, so
  // editing the text afterwards cannot change what gets saved.
  const [analyzedRequest, setAnalyzedRequest] = useState<AnalyzeRequest | null>(null);
  const [exporting, setExporting] = useState(false);

  const [savingSubmission, setSavingSubmission] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submissionsRefreshKey, setSubmissionsRefreshKey] = useState(0);

  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    const slowTimer = setTimeout(() => setServerWaking(true), SLOW_START_MS);

    async function loadModels() {
      setModelsLoading(true);
      setModelsError(null);

      try {
        const response = await getModels();
        if (cancelled) {
          return;
        }

        setModels(response.models);
        const defaultModel = chooseDefaultModel(response.models);
        setSelectedModelIds(defaultModel ? [defaultModel] : []);
        setBaselineModelId(defaultModel);
      } catch (error) {
        if (!cancelled) {
          setModelsError(
            error instanceof Error ? error.message : "Failed to fetch models."
          );
        }
      } finally {
        clearTimeout(slowTimer);
        if (!cancelled) {
          setServerWaking(false);
          setModelsLoading(false);
        }
      }
    }

    loadModels();
    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, [connectAttempt]);

  function toggleModel(modelId: string) {
    setSelectedModelIds((current) => {
      if (current.includes(modelId)) {
        return current.filter((id) => id !== modelId);
      }
      return [...current, modelId];
    });
  }

  async function handleAnalyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setAnalyzing(true);
    setAnalyzeError(null);
    setSubmissionSuccess(null);
    setSubmissionError(null);

    try {
      const request: AnalyzeRequest = {
        text,
        model_ids: selectedModelIds,
        baseline_model_id: baselineModelId || null,
      };
      const response = await analyzeText(request);
      setResult(response);
      setAnalyzedRequest(request);
    } catch (error) {
      setAnalyzeError(
        error instanceof Error ? error.message : "Analyze request failed."
      );
      setResult(null);
      setAnalyzedRequest(null);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSaveAnalysis() {
    if (!analyzedRequest) {
      return;
    }
    setSavingSubmission(true);
    setSubmissionSuccess(null);
    setSubmissionError(null);

    try {
      const response = await saveSubmissionFromAnalysis(analyzedRequest);
      setSubmissionSuccess(`Saved submission #${response.id}`);
      setSubmissionsRefreshKey((current) => current + 1);
    } catch (error) {
      setSubmissionError(
        error instanceof Error ? error.message : "Failed to save submission."
      );
    } finally {
      setSavingSubmission(false);
    }
  }

  async function handleExport(format: "csv" | "json") {
    if (!analyzedRequest) {
      return;
    }
    setExporting(true);
    setSubmissionSuccess(null);
    setSubmissionError(null);

    try {
      const url = URL.createObjectURL(await exportAnalysis(analyzedRequest, format));
      const link = document.createElement("a");
      link.href = url;
      link.download = `polyglotbench_export.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  async function handleLoadLeaderboard() {
    setShowLeaderboard(true);
    setLeaderboardLoading(true);
    setLeaderboardError(null);

    try {
      const response = await getLeaderboard();
      setLeaderboard(response);
    } catch (error) {
      setLeaderboardError(
        error instanceof Error ? error.message : "Failed to load leaderboard."
      );
      setLeaderboard(null);
    } finally {
      setLeaderboardLoading(false);
    }
  }

  const summary = useMemo(() => {
    if (!result || result.analyses.length === 0) {
      return null;
    }

    const fairnessValues = result.analyses.map((item) => item.fairness_score);
    const multiplierValues = result.analyses.map((item) => item.token_multiplier);

    return {
      modelCount: result.analyses.length,
      baseline: result.baseline_model_id,
      lowestFairness: Math.min(...fairnessValues),
      highestMultiplier: Math.max(...multiplierValues),
      languageDetected: result.analyses[0]?.language_detected ?? "unknown",
    };
  }, [result]);

  return (
    <div className="app-shell">
      <header className="hero">
        <h1>PolyglotBench</h1>
        <p className="hero-subtitle">Live Tokenization Fairness Observatory</p>
        <p className="hero-description">
          Compare multilingual text across model tokenizers to estimate token inflation,
          cost, latency, and fairness disparities.
        </p>
      </header>

      {modelsLoading && (
        <div className="status-banner" role="status">
          {serverWaking
            ? "Waking up the server. This can take about a minute after a quiet spell."
            : "Loading models..."}
        </div>
      )}
      {modelsError && (
        <div className="status-banner error" role="alert">
          {modelsError}{" "}
          <button
            type="button"
            className="example-button"
            onClick={() => setConnectAttempt((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      )}

      <main className="layout">
        <form className="control-stack" onSubmit={handleAnalyze}>
          <TextInputPanel
            text={text}
            onTextChange={setText}
            disabled={modelsLoading || analyzing || savingSubmission}
          />
          <ModelSelector
            models={models}
            selectedModelIds={selectedModelIds}
            baselineModelId={baselineModelId}
            onToggleModel={toggleModel}
            onBaselineChange={setBaselineModelId}
            disabled={modelsLoading || analyzing || savingSubmission}
          />
          <MetricExplainer />
          <button
            className="analyze-button"
            type="submit"
            disabled={
              modelsLoading ||
              analyzing ||
              models.length === 0 ||
              selectedModelIds.length === 0 ||
              text.trim().length === 0
            }
          >
            {analyzing ? "Analyzing..." : "Analyze Text"}
          </button>
          <button
            className="leaderboard-button"
            type="button"
            disabled={modelsLoading || leaderboardLoading}
            onClick={handleLoadLeaderboard}
          >
            {leaderboardLoading ? "Loading Leaderboard..." : "View Fairness Leaderboard"}
          </button>
          {analyzeError && <div className="status-banner error">{analyzeError}</div>}
          {leaderboardError && (
            <div className="status-banner error">{leaderboardError}</div>
          )}
        </form>

        <section className="results-panel">
          <h2>Results</h2>
          {!result && (
            <p className="panel-hint">
              Run analysis to view model-by-model tokenization metrics.
            </p>
          )}

          {summary && (
            <section className="results-block">
              <h3>Summary Metrics</h3>
              <div className="metric-grid">
                <MetricCard label="Models analyzed" value={String(summary.modelCount)} />
                <MetricCard label="Baseline model" value={summary.baseline} />
                <MetricCard
                  label="Lowest fairness score"
                  value={`${summary.lowestFairness.toFixed(2)} / 100`}
                />
                <MetricCard
                  label="Highest token multiplier"
                  value={`${summary.highestMultiplier.toFixed(2)}x`}
                />
              </div>
              <div className="result-actions">
                <button
                  type="button"
                  className="save-analysis-button"
                  disabled={savingSubmission || analyzing}
                  onClick={handleSaveAnalysis}
                >
                  {savingSubmission ? "Saving..." : "Save this analysis"}
                </button>
                <button
                  type="button"
                  className="save-analysis-button export-button"
                  disabled={exporting || analyzing}
                  onClick={() => handleExport("csv")}
                >
                  Download CSV
                </button>
                <button
                  type="button"
                  className="save-analysis-button export-button"
                  disabled={exporting || analyzing}
                  onClick={() => handleExport("json")}
                >
                  Download JSON
                </button>
              </div>
              <p className="panel-hint">
                Saved analyses are public, including the first 120 characters of the text.
              </p>
              {submissionSuccess && (
                <div className="status-banner success">{submissionSuccess}</div>
              )}
              {submissionError && (
                <div className="status-banner error">{submissionError}</div>
              )}
            </section>
          )}

          {result && (
            <section className="results-block">
              <h3>Visual Comparisons</h3>
              <div className="language-badge">
                Language Detected: <strong>{summary?.languageDetected ?? "unknown"}</strong>
              </div>
              <Suspense fallback={<p className="panel-hint">Loading charts...</p>}>
                <ResultsCharts analyses={result.analyses} />
              </Suspense>
            </section>
          )}

          {result && (
            <section className="results-block">
              <h3>Detailed Metrics Table</h3>
              <ResultsTable analyses={result.analyses} />
            </section>
          )}

          {showLeaderboard && (
            <section className="results-block">
              <h3>Fairness Leaderboard</h3>
              {leaderboardLoading && (
                <p className="panel-hint">Computing leaderboard from multilingual benchmarks...</p>
              )}
              {leaderboard && (
                <>
                  <p className="panel-hint leaderboard-meta">
                    Languages benchmarked: {leaderboard.languages.join(", ")}
                  </p>
                  <LeaderboardTable rows={leaderboard.leaderboard} />
                  {leaderboard.unavailable_models.length > 0 && (
                    <p className="panel-hint">
                      Not ranked because of a temporary error:{" "}
                      {leaderboard.unavailable_models.join(", ")}
                    </p>
                  )}
                </>
              )}
            </section>
          )}

          <section className="results-block">
            <h3>Recent Community Analyses</h3>
            <SubmissionsPanel refreshKey={submissionsRefreshKey + connectAttempt} />
          </section>
        </section>
      </main>
    </div>
  );
}
