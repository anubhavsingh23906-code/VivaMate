import { afterEach, describe, expect, it, vi } from 'vitest';
import { startExamTimer } from '@/lib/exam-timer';

afterEach(() => {
  vi.useRealTimers();
});

describe('exam timer', () => {
  it('ticks down and expires once when it reaches zero', () => {
    vi.useFakeTimers();
    const ticks = vi.fn();
    const expire = vi.fn();
    startExamTimer(2, ticks, expire);

    vi.advanceTimersByTime(1000);
    expect(ticks).toHaveBeenLastCalledWith(1);
    expect(expire).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    vi.advanceTimersByTime(5000);
    expect(ticks).toHaveBeenLastCalledWith(0);
    expect(expire).toHaveBeenCalledOnce();
  });

  it('does not expire after cleanup', () => {
    vi.useFakeTimers();
    const expire = vi.fn();
    const cleanup = startExamTimer(2, vi.fn(), expire);
    cleanup();
    vi.advanceTimersByTime(3000);
    expect(expire).not.toHaveBeenCalled();
  });
});
