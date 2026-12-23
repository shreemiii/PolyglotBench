import type {
  AnalyzeRequest,
  AnalyzeResponse,
  LeaderboardResponse,
  ModelsResponse,
  SubmissionResponse,
  SubmissionsResponse,
} from "../types/api";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

// Free hosting puts the server to sleep. Waking it can take about a minute, and
// requests fail in the meantime, so reads keep retrying for a while.
const RETRY_DELAYS_MS = [2000, 3000, 5000, 5000, 10000, 10000, 15000, 15000];
const SERVER_STARTING = new Set([502, 503, 504]);

export const UNREACHABLE_MESSAGE =
  "The server is not responding. It may still be starting, so please try again in a minute.";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// FastAPI sends a string for our own errors and a list for validation errors.
export function errorMessage(payload: unknown, fallback: string): string {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (item as { msg?: unknown }).msg)
      .filter((msg): msg is string => typeof msg === "string");
    if (messages.length > 0) {
      return messages.join(". ");
    }
  }
  return fallback;
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  const options: RequestInit = init?.body
    ? { ...init, headers: { "Content-Type": "application/json" } }
    : { ...init };
  const delays = init?.method === "POST" ? [] : RETRY_DELAYS_MS;

  for (let attempt = 0; ; attempt += 1) {
    let response: Response | null = null;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, options);
    } catch {
      // Network error: the server is unreachable or still starting.
    }

    if (response && !SERVER_STARTING.has(response.status)) {
      if (response.ok) {
        return response;
      }
      const payload = await response.json().catch(() => null);
      throw new Error(errorMessage(payload, response.statusText || "Request failed."));
    }
    if (attempt >= delays.length) {
      throw new Error(UNREACHABLE_MESSAGE);
    }
    await wait(delays[attempt]);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init);
  return (await response.json()) as T;
}

function post(payload: unknown): RequestInit {
  return { method: "POST", body: JSON.stringify(payload) };
}

export function getModels(): Promise<ModelsResponse> {
  return request<ModelsResponse>("/models");
}

export function analyzeText(payload: AnalyzeRequest): Promise<AnalyzeResponse> {
  return request<AnalyzeResponse>("/analyze", post(payload));
}

export async function exportAnalysis(
  payload: AnalyzeRequest,
  format: "csv" | "json"
): Promise<Blob> {
  const response = await send("/export", post({ ...payload, format }));
  return response.blob();
}

export function getLeaderboard(): Promise<LeaderboardResponse> {
  return request<LeaderboardResponse>("/leaderboard");
}

export function saveSubmissionFromAnalysis(
  payload: AnalyzeRequest
): Promise<SubmissionResponse> {
  return request<SubmissionResponse>("/submissions/from-analysis", post(payload));
}

export function getSubmissions(limit = 20): Promise<SubmissionsResponse> {
  return request<SubmissionsResponse>(`/submissions?limit=${limit}`);
}
