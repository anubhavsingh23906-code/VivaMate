import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Square, Clock3, AudioLines, MessageSquare, CircleHelp } from 'lucide-react';
import { ExaminerOrb, DemoNotice, Panel, PageHeading } from '@/components/vivamate/shared';
import { routeHead, type VivaSetup } from '@/lib/viva';
import { createVivaApi, type AnswerEvaluation, type VivaSession } from '@/lib/viva-api';
import { startAudioCapture, type AudioCapture } from '@/lib/audio-recorder';
import { startExamTimer } from '@/lib/exam-timer';

export const Route = createFileRoute('/viva')({
  validateSearch: (s: Record<string, unknown>): { subject?: string; difficulty?: string; duration?: number } => ({
    ...(typeof s['subject'] === 'string' ? { subject: s['subject'] } : {}),
    ...(typeof s['difficulty'] === 'string' ? { difficulty: s['difficulty'] } : {}),
    ...(typeof s['duration'] === 'number' ? { duration: s['duration'] } : {}),
  }),
  head: () => routeHead('Viva room', 'Take a live AI viva with voice transcription and adaptive follow-up questions.'),
  component: Viva,
});

const apiBase = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? 'http://127.0.0.1:8000';
const api = createVivaApi(apiBase, async () => null);

type VoiceState = 'starting' | 'speaking' | 'thinking' | 'ready' | 'error' | 'ended';
type MicrophoneState = 'idle' | 'ready' | 'recording' | 'processing';

export function Viva() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const ending = useRef(false);
  const sessionStartPromise = useRef<Promise<VivaSession> | null>(null);
  const capture = useRef<AudioCapture | null>(null);
  const activeAudio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const endVivaRef = useRef<() => void>(() => undefined);
  const pendingAudio = useRef<Blob | null>(null);
  const [audioAvailable, setAudioAvailable] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [question, setQuestion] = useState('Starting your viva…');
  const [questionNumber, setQuestionNumber] = useState(1);
  const [transcript, setTranscript] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [history, setHistory] = useState<{ answer: string; feedback: AnswerEvaluation }[]>([]);
  const [voiceState, setVoiceState] = useState<VoiceState>('starting');
  const [microphoneState, setMicrophoneState] = useState<MicrophoneState>('idle');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState((search.duration ?? 10) * 60);
  const [initializationAttempt, setInitializationAttempt] = useState(0);

  const releasePlayback = useCallback(() => {
    activeAudio.current?.pause();
    activeAudio.current = null;
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
  }, []);

  const playQuestionAudio = useCallback(async (blob: Blob) => {
    setVoiceState('speaking');
    setMicrophoneState('idle');
    setError('');
    releasePlayback();
    const url = URL.createObjectURL(blob);
    audioUrl.current = url;
    const audio = new Audio(url);
    activeAudio.current = audio;
    let completed = false;
    const finish = (playbackError?: string) => {
      if (completed) return;
      completed = true;
      releasePlayback();
      if (ending.current) return;
      if (!playbackError) {
        pendingAudio.current = null;
        setAudioAvailable(false);
      }
      setVoiceState('ready');
      setMicrophoneState('ready');
      if (playbackError) setError(playbackError);
    };
    audio.onended = () => finish();
    audio.onerror = () => finish('Examiner audio could not be played. Try Play question audio or read the question.');
    try {
      await audio.play();
    } catch (err) {
      finish(err instanceof Error && err.name === 'NotAllowedError'
        ? 'Browser playback was blocked. Select Play question audio to hear the examiner.'
        : 'Examiner audio could not be played. Select Play question audio or read the question.');
    }
  }, [releasePlayback]);

  const speak = useCallback(async (text: string) => {
    setVoiceState('speaking');
    setMicrophoneState('idle');
    pendingAudio.current = null;
    setAudioAvailable(false);
    try {
      const blob = await api.synthesize(text);
      if (ending.current) return;
      pendingAudio.current = blob;
      setAudioAvailable(true);
      await playQuestionAudio(blob);
    } catch (err) {
      if (ending.current) return;
      setVoiceState('ready');
      setMicrophoneState('ready');
      setError(err instanceof Error ? err.message : 'Examiner audio is unavailable. You can read the question and continue.');
    }
  }, [playQuestionAudio]);

  useEffect(() => {
    let active = true;
    ending.current = false;
    const setup: VivaSetup = {
      subject: (search.subject as VivaSetup['subject']) ?? 'Machine Learning',
      difficulty: (search.difficulty as VivaSetup['difficulty']) ?? 'Intermediate',
      duration: (search.duration as VivaSetup['duration']) ?? 10,
    };
    const request = sessionStartPromise.current ??= Promise.resolve().then(() => api.start(setup));
    request.then(session => {
      if (!active || ending.current) return;
      setSessionId(session.id);
      setQuestion(session.question);
      void speak(session.question);
    }).catch(err => {
      if (!active || ending.current) return;
      if (sessionStartPromise.current === request) sessionStartPromise.current = null;
      setVoiceState('error');
      setQuestion('Could not start your viva.');
      setError(err instanceof Error ? err.message : 'Could not start the viva.');
    });
    return () => { active = false; };
  }, [search.subject, search.difficulty, search.duration, speak, initializationAttempt]);

  async function submitAnswer(text: string) {
    if (!sessionId || !text.trim() || ending.current || seconds <= 0) return;
    setVoiceState('thinking');
    setMicrophoneState('processing');
    setError('');
    setTranscript(text.trim());
    try {
      const result = await api.submitAnswer(sessionId, text.trim());
      if (ending.current) return;
      setHistory(items => [...items, { answer: text.trim(), feedback: result.evaluation }]);
      setQuestion(result.question);
      setQuestionNumber(value => value + 1);
      setTypedAnswer('');
      void speak(result.question);
    } catch (err) {
      if (ending.current) return;
      setVoiceState('error');
      setMicrophoneState('ready');
      setError(err instanceof Error ? err.message : 'Could not evaluate the answer.');
    }
  }

  async function handleRecordedAudio(audio: Blob) {
    capture.current = null;
    if (ending.current) return;
    setMicrophoneState('processing');
    setVoiceState('thinking');
    if (!audio.size) {
      setMicrophoneState('ready');
      setVoiceState('ready');
      setError('No audio was captured. Try again or type your answer.');
      return;
    }
    try {
      const result = await api.transcribe(sessionId, audio);
      if (ending.current) return;
      if (!result.text.trim()) throw new Error('No speech was detected. Try again or type your answer.');
      setTranscript(result.text);
      await submitAnswer(result.text);
    } catch (err) {
      if (ending.current) return;
      setVoiceState('error');
      setMicrophoneState('ready');
      setError(err instanceof Error ? err.message : 'Audio processing failed. You can type your answer instead.');
    }
  }

  async function startRecording() {
    if (!sessionId || ending.current || seconds <= 0 || microphoneState !== 'ready') return;
    setMicrophoneState('processing');
    setError('');
    try {
      const audioCapture = await startAudioCapture(
        audio => { void handleRecordedAudio(audio); },
        captureError => {
          if (ending.current) return;
          capture.current = null;
          setMicrophoneState('ready');
          setVoiceState('error');
          setError(captureError.message);
        },
      );
      if (ending.current || seconds <= 0) {
        audioCapture.dispose();
        return;
      }
      capture.current = audioCapture;
      setMicrophoneState('recording');
      setVoiceState('ready');
    } catch (err) {
      if (ending.current) return;
      setMicrophoneState('ready');
      setVoiceState('ready');
      const errorName = typeof err === 'object' && err !== null && 'name' in err ? err.name : undefined;
      if (errorName === 'NotAllowedError') {
        setError('Microphone permission was denied. Allow microphone access in your browser or type your answer.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not start microphone recording.');
      }
    }
  }

  function retrySession() {
    sessionStartPromise.current = null;
    setError('');
    setSessionId('');
    setQuestion('Starting your viva…');
    setVoiceState('starting');
    setMicrophoneState('idle');
    setInitializationAttempt(attempt => attempt + 1);
  }

  function stopRecording() {
    if (microphoneState !== 'recording') return;
    setMicrophoneState('processing');
    capture.current?.stop();
  }

  const endViva = useCallback(async () => {
    if (!sessionId || ending.current) return;
    ending.current = true;
    setVoiceState('ended');
    setMicrophoneState('idle');
    pendingAudio.current = null;
    setAudioAvailable(false);
    capture.current?.dispose();
    capture.current = null;
    releasePlayback();
    await navigate({ to: '/results', search: { sessionId } });
  }, [navigate, releasePlayback, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    endVivaRef.current = () => { void endViva(); };
  }, [endViva, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    return startExamTimer((search.duration ?? 10) * 60, setSeconds, () => endVivaRef.current());
  }, [search.duration, sessionId]);

  useEffect(() => () => {
    ending.current = true;
    capture.current?.dispose();
    releasePlayback();
  }, [releasePlayback]);

  const minutes = Math.floor(seconds / 60);
  const remaining = String(seconds % 60).padStart(2, '0');
  const canRecord = !!sessionId && microphoneState === 'ready' && voiceState !== 'thinking' && voiceState !== 'speaking' && seconds > 0 && !ending.current;
  const canSubmitTyped = !!sessionId && !!typedAnswer.trim() && microphoneState === 'ready' && seconds > 0 && !ending.current;
  const recordingButtonLabel = !sessionId
    ? error ? 'Viva unavailable' : 'Preparing viva…'
    : microphoneState === 'processing'
      ? voiceState === 'thinking' ? 'Processing answer…' : 'Starting microphone…'
      : voiceState === 'speaking'
        ? 'Examiner speaking…'
        : canRecord ? 'Start recording' : 'Recording unavailable';
  const microphoneLabel = microphoneState === 'recording'
    ? 'Recording — tap to stop'
    : microphoneState === 'processing'
      ? voiceState === 'thinking' ? 'Processing your answer…' : 'Requesting microphone access…'
      : microphoneState === 'ready'
        ? 'Microphone ready — tap to start recording'
        : !sessionId
          ? error ? 'Viva unavailable' : 'Preparing viva…'
          : 'Waiting for examiner…';

  return <>
    <PageHeading eyebrow="YOUR SPACE TO THINK OUT LOUD" title="Meet your examiner" subtitle={`${search.subject ?? 'Machine Learning'} · ${search.difficulty ?? 'Intermediate'}`} action={<span className="room-timer"><Clock3 size={17}/>{minutes}:{remaining}<span>{voiceState}</span></span>}/>
    <DemoNotice>Educational practice session. Audio is sent to the FastAPI backend and Gradium is used only when configured. Evaluation states whether it used the LLM or heuristic fallback.</DemoNotice>
    <div className="viva-layout">
      <Panel className="examiner-panel">
        <span className="disconnected-status"><span/>AI examiner</span>
        <ExaminerOrb large/>
        <h2>Your personal AI examiner</h2>
        <p>Answer clearly, one idea at a time.</p>
        {error && <p role="alert" className="recording-error">{error}</p>}
        <div className="voice-statuses"><span><AudioLines size={13}/>Speaking</span><span><Mic size={13}/>Listening</span><span><CircleHelp size={13}/>Thinking</span></div>
        <div className="question-box"><span>QUESTION {questionNumber}</span><h3>{question}</h3></div>
        {audioAvailable && <button className="secondary-button" disabled={voiceState === 'speaking'} onClick={() => {
          const audio = pendingAudio.current;
          if (audio) void playQuestionAudio(audio);
        }}>Play question audio</button>}
        {microphoneState === 'recording'
          ? <button className="mic-button" aria-label="Stop recording" onClick={stopRecording}><Square size={18}/><span>Stop recording</span></button>
          : <button className="mic-button" aria-label={recordingButtonLabel} disabled={!canRecord} onClick={() => void startRecording()}><Mic size={18}/><span>{recordingButtonLabel}</span></button>}
        <span className="microphone-label" role="status">{microphoneLabel}</span>
        {!sessionId && voiceState === 'error' && <button className="secondary-button" onClick={retrySession}>Retry session</button>}
        <div className="room-actions"><button className="end-button" disabled={!sessionId || voiceState === 'ended'} onClick={() => void endViva()}><Square size={13}/>End examination</button></div>
      </Panel>
      <div className="room-right">
        <Panel className="transcript-panel">
          <div className="panel-heading"><div><h2>Live transcription</h2><p>Your words, as you speak.</p></div><MicOff size={18} className="muted"/></div>
          <div className={transcript ? 'transcript-text' : 'transcript-empty'}>{transcript ? <p>{transcript}</p> : <><AudioLines size={30}/><p>Waiting for your answer</p><small>Microphone audio is processed securely by the backend.</small></>}</div>
        </Panel>
        <Panel className="notes-panel">
          <h2>Typed answer</h2>
          <p>Use this fallback if microphone access or transcription is unavailable.</p>
          <textarea aria-label="Typed answer" placeholder="Type your answer here…" value={typedAnswer} onChange={e => setTypedAnswer(e.target.value)}/>
          <button className="secondary-button" disabled={!canSubmitTyped} onClick={() => void submitAnswer(typedAnswer)}>Submit answer</button>
        </Panel>
        <Panel className="history-panel">
          <h2><MessageSquare size={17}/>Answer feedback</h2>
          {history.length ? history.map((item, i) => <div className="history-note" key={i}>
            <span>Answer {i + 1} · {item.feedback.method === 'llm' ? 'LLM evaluation' : 'Heuristic fallback evaluation'}</span>
            <p>{item.answer}</p>
            <small>{item.feedback.explanation}</small>
            <p><strong>Correct:</strong> {item.feedback.correctPoints.join(' ') || 'No specific correct points were identified.'}</p>
            <p><strong>Missing concepts:</strong> {item.feedback.missingConcepts.join(', ') || 'None identified.'}</p>
            <p><strong>Incorrect statements:</strong> {item.feedback.incorrectStatements.join(' ') || 'None identified.'}</p>
            <p><strong>Model answer:</strong> {item.feedback.modelAnswer}</p>
            <p><strong>Improve:</strong> {item.feedback.improvementSuggestions.join(' ')}</p>
          </div>) : <p className="empty-history">No answers submitted yet.</p>}
        </Panel>
      </div>
    </div>
  </>;
}
