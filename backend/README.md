# VivaMate FastAPI Backend

## Run

Use Python 3.12 on Windows.

```powershell
cd backend
py -3.12 -m pip install -r requirements.txt
Copy-Item .env.example .env
py -3.12 -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000/docs`.

## API

- `GET /health`
- `POST /v1/vivas`
- `POST /v1/vivas/{id}/answers`
- `POST /v1/vivas/{id}/end`
- `POST /v1/speech/transcriptions`
- `POST /v1/speech/tts`

## Credentials

Set `GRADIUM_API_KEY` for real Gradium STT and TTS. Set `GRADIUM_VOICE_ID` to a catalog voice UID.

Set `LLM_API_KEY`, `LLM_API_BASE`, and `LLM_MODEL` for adaptive LLM questions and structured answer evaluation. The backend uses an OpenAI-compatible chat completions API with JSON-mode output validated by Pydantic. Without a usable LLM response it returns a clearly labeled heuristic evaluation.

Keys are read only from the backend environment. Never add them to `VITE_*` variables or React source.

## Gradium contract

STT uses `POST https://api.gradium.ai/api/speech/asr` with `x-api-key`, the raw audio body, and `Content-Type: audio/wav`. The browser may record Ogg Opus, WebM/Opus, or MP4 audio; the backend validates and decodes these formats with PyAV, converts to mono 24 kHz PCM WAV, and only then calls Gradium. Uploads are limited to 15 MB and five minutes.

TTS uses `POST https://api.gradium.ai/api/speech/tts` with `x-api-key` and JSON `{ text, voice_id, model_name, output_format, only_audio }`.

## Tests

```powershell
py -3.12 -m pytest -q
```
