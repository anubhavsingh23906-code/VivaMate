# VivaMate integration

The frontend and FastAPI backend now share this contract:

- `POST /v1/vivas`
- `POST /v1/vivas/{id}/answers`
- `POST /v1/vivas/{id}/end`
- `POST /v1/speech/transcriptions`
- `POST /v1/speech/tts`
- `GET /health`

Set `VITE_API_BASE_URL` in the frontend environment if the backend is not at `http://localhost:8000`.

Configure backend `GRADIUM_API_KEY` and `GRADIUM_VOICE_ID` for live voice. Gradium keys stay exclusively in FastAPI. The browser recorder may produce Ogg Opus, WebM/Opus, or MP4; FastAPI limits uploads to 15 MB/five minutes, decodes them to mono 24 kHz WAV, and sends only WAV to Gradium STT.

Configure `LLM_API_KEY`, `LLM_API_BASE`, and `LLM_MODEL` for provider-backed adaptive questions and structured LLM answer evaluation. Evaluation responses are Pydantic-validated; a missing/unavailable provider uses a clearly labeled heuristic fallback that does not verify correctness.

Microphone errors, no-speech results, provider failures, and backend outages are surfaced in the viva room. Browser playback blocks expose a user-initiated replay control, and typed answers remain available as a fallback. The selected duration ends the session in the frontend and is independently enforced by FastAPI.
