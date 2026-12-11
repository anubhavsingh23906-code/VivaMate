# VivaMate FastAPI handoff
The app is an explicitly labeled UI preview. No AI, audio processing, authentication, or persistent examination records are connected. Sample results are independent of preview notes.

`src/lib/viva-api.ts` provides a typed adapter for a proposed contract. Confirm the contract against the real backend before wiring UI calls:
- POST /v1/vivas with subject, difficulty, duration → id, question, status.
- POST /v1/vivas/{id}/answers with text → id, question, status.
- POST /v1/vivas/{id}/end → numeric scoring dimensions, strengths, weaknesses, recommendations.

Supply an HTTPS backend URL and an authenticated access-token function to createVivaApi. Configure CORS for the published app origin. Validate response schemas against the actual backend before production use. Never store provider secrets or service keys in browser code.

Voice integration requires an agreed authenticated WebSocket/audio protocol, supported format, sample rate, transcription events, and examiner audio events. FastAPI should hold Gradium keys and proxy the service. Implement microphone permission, capture/stop, playback cleanup, reconnect/error states, and server-produced statuses only after that protocol is supplied.

Demo student name, streak, metrics, dates, sessions, and feedback are illustrative, not real user activity. Preview notes are transient React state, intentionally not examination storage.
