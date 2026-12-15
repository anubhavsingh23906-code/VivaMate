export function startExamTimer(
  durationSeconds: number,
  onTick: (secondsRemaining: number) => void,
  onExpire: () => void,
): () => void {
  let remaining = Math.max(0, Math.floor(durationSeconds));
  onTick(remaining);
  if (remaining === 0) {
    onExpire();
    return () => undefined;
  }

  const timer = window.setInterval(() => {
    remaining = Math.max(0, remaining - 1);
    onTick(remaining);
    if (remaining === 0) {
      window.clearInterval(timer);
      onExpire();
    }
  }, 1000);
  return () => window.clearInterval(timer);
}
