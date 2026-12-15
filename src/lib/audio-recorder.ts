export type AudioCapture = {
  stop: () => void;
  dispose: () => void;
};

const MIME_TYPES = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4'];

export async function startAudioCapture(
  onAudio: (audio: Blob) => void,
  onError: (error: Error) => void = () => undefined,
): Promise<AudioCapture> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(window.isSecureContext
      ? 'Microphone capture is not supported in this browser.'
      : 'Microphone access requires a secure connection (HTTPS or localhost). Open the viva from a secure address or type your answer.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Audio recording is not supported in this browser.');
  }

  const mimeType = MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) {
    throw new Error('This browser does not support a compatible microphone recording format.');
  }

  const media = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    media.getTracks().forEach(track => track.stop());
  };

  try {
    const recorder = new MediaRecorder(media, { mimeType });
    const chunks: Blob[] = [];
    let failed = false;
    recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      release();
      if (!failed) onAudio(new Blob(chunks, { type: recorder.mimeType || mimeType }));
    };
    recorder.onerror = () => {
      failed = true;
      release();
      onError(new Error('Microphone recording failed. Try again or type your answer.'));
    };
    recorder.start();
    return {
      stop: () => {
        if (recorder.state === 'recording') recorder.stop();
      },
      dispose: () => {
        if (recorder.state === 'recording') recorder.stop();
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
