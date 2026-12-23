import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
  analyzeText,
  errorMessage,
  exportAnalysis,
  getModels,
  UNREACHABLE_MESSAGE,
} from "./client";

const fetchMock = vi.fn();
const analyzeRequest = { text: "hello", model_ids: ["gpt-4o"] };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("keeps retrying reads while the server wakes up", async () => {
  fetchMock
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(json({ models: [] }));

  const result = getModels();
  await vi.runAllTimersAsync();

  expect(await result).toEqual({ models: [] });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test("gives up with a clear message when the server never answers", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

  const result = expect(getModels()).rejects.toThrow(UNREACHABLE_MESSAGE);
  await vi.runAllTimersAsync();
  await result;
});

test("does not repeat a request that sends data", async () => {
  fetchMock.mockResolvedValue(new Response("", { status: 502 }));

  await expect(analyzeText(analyzeRequest)).rejects.toThrow(UNREACHABLE_MESSAGE);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("shows the server's own error without retrying", async () => {
  fetchMock.mockImplementation(async () => json({ detail: "Text must not be empty." }, 400));

  await expect(getModels()).rejects.toThrow("Text must not be empty.");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("reads validation errors, which arrive as a list", () => {
  const payload = { detail: [{ msg: "Field required" }, { msg: "Too short" }] };
  expect(errorMessage(payload, "fallback")).toBe("Field required. Too short");
  expect(errorMessage(null, "fallback")).toBe("fallback");
});

test("exports the requested format", async () => {
  fetchMock.mockResolvedValue(new Response("a,b"));

  const blob = await exportAnalysis(analyzeRequest, "csv");

  expect(await blob.text()).toBe("a,b");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    ...analyzeRequest,
    format: "csv",
  });
});
