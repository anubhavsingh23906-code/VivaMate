import { validateSetup, type VivaSetup } from './viva';
export type VivaSession = { id: string; question: string; status: 'listening' | 'thinking' | 'speaking' | 'ready' };
export type VivaResult = { overall: number; technicalAccuracy: number; conceptualUnderstanding: number; answerCompleteness: number; communicationClarity: number; strengths: string[]; weaknesses: string[]; recommendations: string[] };
/** FastAPI adapter. Instantiate only with a real backend URL. Private provider keys belong on FastAPI, never in browser code. Expected endpoints are documented in INTEGRATION.md. */
export function createVivaApi(baseUrl: string, getAccessToken: () => Promise<string | null>) {
  async function request<T>(path: string, method: string, data?: unknown): Promise<T> {
    const token = await getAccessToken();
    const response = await fetch(new URL(path, baseUrl), { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) });
    if (!response.ok) throw new Error('Viva service is unavailable. Please try again.');
    return response.json() as Promise<T>;
  }
  return {
    start: (setup: VivaSetup) => { if (!validateSetup(setup)) throw new Error('Invalid viva setup'); return request<VivaSession>('/v1/vivas', 'POST', setup); },
    submitAnswer: (id: string, text: string) => request<VivaSession>(`/v1/vivas/${encodeURIComponent(id)}/answers`, 'POST', { text }),
    end: (id: string) => request<VivaResult>(`/v1/vivas/${encodeURIComponent(id)}/end`, 'POST'),
  };
}
