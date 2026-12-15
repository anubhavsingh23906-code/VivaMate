import { afterEach, describe, expect, it, vi } from 'vitest';
import { startAudioCapture } from '@/lib/audio-recorder';

const originalRecorder = globalThis.MediaRecorder;
const mediaDevices = navigator.mediaDevices ?? ({ } as MediaDevices);
const originalGetUserMedia = mediaDevices.getUserMedia;

Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: mediaDevices });

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.MediaRecorder = originalRecorder;
  Object.defineProperty(mediaDevices, 'getUserMedia', { configurable: true, value: originalGetUserMedia });
});

describe('microphone capture lifecycle', () => {
  it('records, stops, uploads a supported blob, and releases microphone tracks', async () => {
    const stopTrack = vi.fn();
    const track = { stop: stopTrack } as unknown as MediaStreamTrack;
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: vi.fn().mockResolvedValue({ getTracks: () => [track] }),
    });

    class FakeRecorder {
      static isTypeSupported = vi.fn(() => true);
      state = 'inactive';
      mimeType = 'audio/ogg;codecs=opus';
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      onerror?: (event: Event) => void;
      start = vi.fn(() => { this.state = 'recording'; });
      stop = vi.fn(() => {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['recorded audio'], { type: this.mimeType }) });
        this.onstop?.();
      });
      constructor(_stream: MediaStream, _options: MediaRecorderOptions) {}
    }
    globalThis.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder;
    const onAudio = vi.fn();

    const capture = await startAudioCapture(onAudio);
    expect(capture).toBeDefined();
    capture.stop();

    expect(onAudio).toHaveBeenCalledOnce();
    expect(onAudio.mock.calls[0]?.[0]).toBeInstanceOf(Blob);
    expect((onAudio.mock.calls[0]?.[0] as Blob).type).toBe('audio/ogg;codecs=opus');
    expect(stopTrack).toHaveBeenCalledOnce();
  });

  it('surfaces microphone permission errors without starting a recorder', async () => {
    class SupportedRecorder {
      static isTypeSupported = vi.fn(() => true);
    }
    globalThis.MediaRecorder = SupportedRecorder as unknown as typeof MediaRecorder;
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
    });
    await expect(startAudioCapture(vi.fn())).rejects.toMatchObject({ name: 'NotAllowedError' });
  });

  it('surfaces recorder errors and releases the microphone', async () => {
    const stopTrack = vi.fn();
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }),
    });
    class FakeRecorder {
      static isTypeSupported = vi.fn(() => true);
      static instance: FakeRecorder;
      state = 'inactive';
      mimeType = 'audio/ogg;codecs=opus';
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      onerror?: (event: Event) => void;
      start = vi.fn(() => { this.state = 'recording'; });
      stop = vi.fn();
      constructor(_stream: MediaStream, _options: MediaRecorderOptions) {
        FakeRecorder.instance = this;
      }
    }
    globalThis.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder;
    const onError = vi.fn();
    await startAudioCapture(vi.fn(), onError);
    FakeRecorder.instance.onerror?.(new Event('error'));
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Microphone recording failed. Try again or type your answer.' }));
    expect(stopTrack).toHaveBeenCalledOnce();
  });

  it('rejects browsers without a supported recording MIME type', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: getUserMedia });
    class UnsupportedRecorder {
      static isTypeSupported = vi.fn(() => false);
    }
    globalThis.MediaRecorder = UnsupportedRecorder as unknown as typeof MediaRecorder;
    await expect(startAudioCapture(vi.fn())).rejects.toThrow('compatible microphone recording format');
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
