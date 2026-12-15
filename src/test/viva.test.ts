import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSetup, subjects, validateSetup, type VivaSetup } from '@/lib/viva';
import { createVivaApi } from '@/lib/viva-api';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Viva setup rules', () => {
  it('supports each requested subject', () => { expect(subjects).toHaveLength(8); for (const subject of subjects) expect(validateSetup({ ...defaultSetup, subject })).toBe(true); });
  it('supports the three requested difficulties', () => { for (const difficulty of ['Beginner', 'Intermediate', 'Advanced'] as const) expect(validateSetup({ ...defaultSetup, difficulty })).toBe(true); expect(validateSetup({ ...defaultSetup, difficulty: 'Expert' } as unknown as VivaSetup)).toBe(false); });
  it('allows only 5, 10, and 15 minute examinations', () => { for (const duration of [5, 10, 15] as const) expect(validateSetup({ ...defaultSetup, duration })).toBe(true); expect(validateSetup({ ...defaultSetup, duration: 20 } as unknown as VivaSetup)).toBe(false); });
  it('rejects an invalid setup before making a backend call', () => { const api = createVivaApi('https://example.invalid', async () => null); expect(() => api.start({ ...defaultSetup, duration: 20 } as unknown as VivaSetup)).toThrow('Invalid viva setup'); });
});

describe('Viva API audio uploads', () => {
  it('does not upload empty or unsupported audio', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const api = createVivaApi('http://127.0.0.1:8000', async () => null);

    await expect(api.transcribe('session', new Blob())).rejects.toThrow('No audio was captured');
    await expect(api.transcribe('session', new Blob(['audio'], { type: 'audio/aac' }))).rejects.toThrow('recording format is not supported');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets the browser set the multipart content type and names supported audio correctly', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      json: async () => ({ text: 'answer', confidence: null }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const api = createVivaApi('http://127.0.0.1:8000', async () => null);

    await api.transcribe('session', new Blob(['audio'], { type: 'audio/ogg;codecs=opus' }));

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toBeUndefined();
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get('file')).toMatchObject({ name: 'answer.ogg' });
  });

  it('times out a backend request with a useful error', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));
    const api = createVivaApi('http://127.0.0.1:8000', async () => null);
    const pending = api.start(defaultSetup);
    const assertion = expect(pending).rejects.toThrow('did not respond in time');

    await vi.advanceTimersByTimeAsync(90_000);
    await assertion;
  });

  it('times out while reading the session response body', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: () => new Promise<never>(() => undefined),
    }) as unknown as Response));
    const api = createVivaApi('http://127.0.0.1:8000', async () => null);
    const pending = api.start(defaultSetup);
    const assertion = expect(pending).rejects.toThrow('did not respond in time');

    await vi.advanceTimersByTimeAsync(90_000);
    await assertion;
  });

  it('rejects a session response without an ID or initial question', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: '', question: '' }),
    }) as Response));
    const api = createVivaApi('http://127.0.0.1:8000', async () => null);

    await expect(api.start(defaultSetup)).rejects.toThrow('invalid session');
  });
});
