import { validateSetup, type VivaSetup } from './viva';
export type VivaSession = { id: string; question: string; status: 'listening' | 'thinking' | 'speaking' | 'ready' | 'ended'; session_status?: string };
export type AnswerEvaluation = {
  method: 'llm' | 'heuristic';
  technicalAccuracy: number;
  conceptualUnderstanding: number;
  answerCompleteness: number;
  communicationClarity: number;
  explanation: string;
  correctPoints: string[];
  missingPoints: string[];
  missingConcepts: string[];
  incorrectStatements: string[];
  modelAnswer: string;
  improvementSuggestions: string[];
  suggestedFollowUp: string;
};
export type AnswerResult = VivaSession & { evaluation: AnswerEvaluation; feedback: string };
export type VivaResult = { overall: number; technicalAccuracy: number; conceptualUnderstanding: number; answerCompleteness: number; communicationClarity: number; strengths: string[]; weaknesses: string[]; topicsToRevise: string[]; recommendations: string[]; evaluationMethod: 'llm' | 'heuristic' | 'mixed' };
export type TranscriptionResult = { text: string; confidence: number | null };

async function fetchWithTimeout<T>(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string,
  readResponse: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });
  const responsePromise = fetch(input, { ...init, signal: controller.signal }).catch(() => {
    if (controller.signal.aborted) throw new Error(timeoutMessage);
    throw new Error('Could not connect to the viva backend. Check that FastAPI is running and try again.');
  });
  try {
    const response = await Promise.race([responsePromise, timeoutPromise]);
    return await Promise.race([readResponse(response), timeoutPromise]);
  } catch (error) {
    if (controller.signal.aborted) throw new Error(timeoutMessage);
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export function createVivaApi(baseUrl: string, getAccessToken: () => Promise<string | null>) {
  async function request<T>(path: string, method: string, data?: unknown): Promise<T> {
    const token = await getAccessToken();
    return fetchWithTimeout(
      new URL(path, baseUrl),
      { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) },
      90_000,
      'The viva backend did not respond in time. Please retry.',
      async response => {
        if (!response.ok) {
          let detail = 'Viva service is unavailable. Please try again.';
          try {
            const body = await response.json();
            if (typeof body.detail === 'string') detail = body.detail;
          } catch { /* Keep the safe fallback message. */ }
          throw new Error(detail);
        }
        return response.json() as Promise<T>;
      },
    );
  }
  return {
    start: (setup: VivaSetup) => {
      if (!validateSetup(setup)) throw new Error('Invalid viva setup');
      return request<VivaSession>('/v1/vivas', 'POST', setup).then(session => {
        if (
          !session
          || typeof session.id !== 'string'
          || !session.id.trim()
          || typeof session.question !== 'string'
          || !session.question.trim()
        ) {
          throw new Error('The viva backend returned an invalid session. Please retry.');
        }
        return session;
      });
    },
    submitAnswer: (id: string, text: string) => request<AnswerResult>(`/v1/vivas/${encodeURIComponent(id)}/answers`, 'POST', { text }),
    end: (id: string) => request<VivaResult>(`/v1/vivas/${encodeURIComponent(id)}/end`, 'POST'),
    transcribe: async (_id: string, blob: Blob): Promise<TranscriptionResult> => {
      if (!blob.size) throw new Error('No audio was captured. Try recording again or type your answer.');
      const form = new FormData();
      const extension = blob.type.startsWith('audio/ogg') ? 'ogg'
        : blob.type.startsWith('audio/wav') ? 'wav'
          : blob.type.startsWith('audio/mp4') ? 'm4a'
            : blob.type.startsWith('audio/webm') || blob.type.startsWith('video/webm') ? 'webm' : null;
      if (!extension) throw new Error('This recording format is not supported. Try another browser or type your answer.');
      form.append('file', blob, `answer.${extension}`);
      const token = await getAccessToken();
      return fetchWithTimeout(
        new URL('/v1/speech/transcriptions', baseUrl),
        {
          method: 'POST',
          ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
          body: form,
        },
        150_000,
        'Audio transcription took too long. Please try a shorter recording or type your answer.',
        async response => {
          if (!response.ok) {
            let detail = 'Audio transcription failed. You can submit a typed answer instead.';
            try {
              const body = await response.json();
              if (typeof body.detail === 'string') detail = body.detail;
            } catch { /* Use the safe fallback message. */ }
            throw new Error(detail);
          }
          return response.json() as Promise<TranscriptionResult>;
        },
      );
    },
    synthesize: async (text: string): Promise<Blob> => {
      const token = await getAccessToken();
      return fetchWithTimeout(
        new URL('/v1/speech/tts', baseUrl),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ text }),
        },
        60_000,
        'Examiner audio took too long to generate. The written question is still usable.',
        async response => {
          if (!response.ok) throw new Error('Examiner audio is unavailable. The written question is still usable.');
          return response.blob();
        },
      );
    },
  };
}
