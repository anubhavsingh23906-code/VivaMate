import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({ useSearch: () => ({}) }),
  useNavigate: () => vi.fn(),
}));

import { Viva } from "@/routes/viva";

const originalRecorder = globalThis.MediaRecorder;
const mediaDevices = navigator.mediaDevices ?? ({} as MediaDevices);
Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: mediaDevices });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  globalThis.MediaRecorder = originalRecorder;
});

describe("viva room microphone interaction", () => {
  it("starts capture on a user click, transcribes the answer, and loads the next question", async () => {
    const stopTrack = vi.fn();
    let resolveMicrophone: (stream: MediaStream) => void = () => undefined;
    const getUserMedia = vi.fn().mockImplementation(() => new Promise<MediaStream>(resolve => {
      resolveMicrophone = resolve;
    }));
    Object.defineProperty(mediaDevices, "getUserMedia", {
      configurable: true,
      value: getUserMedia,
    });

    class FakeRecorder {
      static isTypeSupported = vi.fn(() => true);
      static instance: FakeRecorder;
      state = "inactive";
      mimeType = "audio/ogg;codecs=opus";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      onerror?: (event: Event) => void;
      start = vi.fn(() => {
        this.state = "recording";
      });
      stop = vi.fn(() => {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["recorded answer"], { type: this.mimeType }) });
        this.onstop?.();
      });
      constructor(_stream: MediaStream, _options: MediaRecorderOptions) {
        FakeRecorder.instance = this;
      }
    }
    globalThis.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder;

    const evaluation = {
      method: "heuristic",
      technicalAccuracy: 70,
      conceptualUnderstanding: 70,
      answerCompleteness: 70,
      communicationClarity: 70,
      explanation: "Good answer.",
      correctPoints: [],
      missingPoints: [],
      missingConcepts: [],
      incorrectStatements: [],
      modelAnswer: "A model answer.",
      improvementSuggestions: [],
      suggestedFollowUp: "",
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/v1/vivas")) {
        expect(url).toBe("http://127.0.0.1:8000/v1/vivas");
        return { ok: true, json: async () => ({ id: "session-1", question: "First question?" }) };
      }
      if (url.endsWith("/v1/speech/tts")) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      if (url.endsWith("/v1/speech/transcriptions")) {
        expect(init?.method).toBe("POST");
        return { ok: true, json: async () => ({ text: "My recorded answer", confidence: 0.9 }) };
      }
      if (url.endsWith("/v1/vivas/session-1/answers")) {
        return {
          ok: true,
          json: async () => ({
            id: "session-1",
            question: "Next question?",
            evaluation,
            feedback: "Answer evaluated.",
          }),
        };
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Viva />);

    expect(await screen.findByText("First question?")).toBeInTheDocument();
    const startButton = await screen.findByRole("button", { name: "Start recording" });
    expect(startButton).toBeVisible();
    expect(startButton).toHaveTextContent("Start recording");
    expect(startButton).toBeEnabled();
    expect(getUserMedia).not.toHaveBeenCalled();

    fireEvent.click(startButton);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    expect(screen.getByRole("button", { name: "Starting microphone…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Requesting microphone access…");
    resolveMicrophone({ getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream);
    expect(await screen.findByRole("button", { name: "Stop recording" })).toBeInTheDocument();
    expect(FakeRecorder.instance.start).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));

    const transcriptMatches = await screen.findAllByText("My recorded answer");
    expect(transcriptMatches.some((node) => node.closest(".transcript-text"))).toBe(true);
    expect(await screen.findByText("Next question?")).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalledOnce();
  });

  it("shows a disabled preparation state until the viva session is ready", async () => {
    let resolveSession: ((response: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/vivas")) {
        return new Promise<Response>(resolve => { resolveSession = resolve; });
      }
      if (url.endsWith("/v1/speech/tts")) {
        return Promise.resolve({ ok: false, status: 503, json: async () => ({}) } as Response);
      }
      throw new Error(`Unexpected request: ${url}`);
    }));

    render(<Viva />);

    const preparingButton = screen.getByRole("button", { name: "Preparing viva…" });
    expect(preparingButton).toBeVisible();
    expect(preparingButton).toBeDisabled();
    await waitFor(() => expect(resolveSession).toBeDefined());
    resolveSession?.({
      ok: true,
      json: async () => ({ id: "session-ready", question: "First question?" }),
    } as Response);

    const startButton = await screen.findByRole("button", { name: "Start recording" });
    expect(startButton).toBeVisible();
    expect(startButton).toHaveTextContent("Start recording");
    expect(startButton).toBeEnabled();
  });

  it("displays the first question under StrictMode without waiting for TTS", async () => {
    let resolveTts: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/vivas")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: "session-strict", question: "First question?" }),
        } as Response);
      }
      if (url.endsWith("/v1/speech/tts")) {
        return new Promise<Response>(resolve => { resolveTts = resolve; });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<StrictMode><Viva /></StrictMode>);

    expect(await screen.findByText("First question?")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/v1/vivas"))).toHaveLength(1);
    expect(screen.getByRole("button", { name: "End examination" })).toBeEnabled();
    resolveTts?.({ ok: false, status: 503, json: async () => ({}) } as Response);
    expect(await screen.findByRole("button", { name: "Start recording" })).toBeEnabled();
  });

  it("ends failed session initialization and allows retry", async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/vivas")) {
        attempts += 1;
        if (attempts === 1) {
          return {
            ok: false,
            status: 503,
            json: async () => ({ detail: "Session service is temporarily unavailable." }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({ id: "session-retry", question: "Question after retry?" }),
        } as Response;
      }
      if (url.endsWith("/v1/speech/tts")) return { ok: false, status: 503, json: async () => ({}) } as Response;
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<StrictMode><Viva /></StrictMode>);

    expect(await screen.findByRole("alert")).toHaveTextContent("Session service is temporarily unavailable.");
    expect(screen.getByText("Could not start your viva.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry session" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry session" }));

    expect(await screen.findByText("Question after retry?")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("shows a recoverable microphone permission error", async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    Object.defineProperty(mediaDevices, "getUserMedia", {
      configurable: true,
      value: getUserMedia,
    });
    class SupportedRecorder {
      static isTypeSupported = vi.fn(() => true);
    }
    globalThis.MediaRecorder = SupportedRecorder as unknown as typeof MediaRecorder;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/vivas")) {
        return { ok: true, json: async () => ({ id: "session-2", question: "First question?" }) };
      }
      if (url.endsWith("/v1/speech/tts")) return { ok: false, status: 503, json: async () => ({}) };
      throw new Error(`Unexpected request: ${url}`);
    }));

    render(<Viva />);
    const startButton = await screen.findByRole("button", { name: "Start recording" });
    fireEvent.click(startButton);

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(
      "Microphone permission was denied. Allow microphone access in your browser or type your answer.",
    ));
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert")).toHaveClass("recording-error");
    expect(screen.getByRole("status")).toHaveTextContent("Microphone ready — tap to start recording");
    expect(screen.getByRole("button", { name: "Start recording" })).toBeEnabled();
  });
});
