import json
from typing import Any

import httpx

from app.config import settings


class ExternalServiceError(RuntimeError):
    pass


class GradiumService:
    def __init__(self) -> None:
        self.api_key = settings.gradium_api_key
        self.base_url = settings.gradium_api_base.rstrip("/")

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    async def transcribe(self, audio: bytes, content_type: str) -> dict[str, Any]:
        if not self.configured:
            raise ExternalServiceError("GRADIUM_API_KEY is not configured")

        params = {"json_config": json.dumps({"language": "any", "delay_in_frames": 10})}
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{self.base_url}/speech/asr",
                    params=params,
                    content=audio,
                    headers={"x-api-key": self.api_key, "Content-Type": content_type},
                )
        except httpx.TimeoutException as exc:
            raise ExternalServiceError("Gradium STT request timed out. Please retry.") from exc
        except httpx.RequestError as exc:
            raise ExternalServiceError("Could not connect to Gradium STT. Please retry.") from exc
        if response.status_code >= 400:
            raise ExternalServiceError(f"Gradium STT failed ({response.status_code})")

        transcript: list[str] = []
        confidence: float | None = None
        for line in response.text.splitlines():
            if not line:
                continue
            try:
                message = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ExternalServiceError("Gradium STT returned an invalid response") from exc
            if not isinstance(message, dict):
                raise ExternalServiceError("Gradium STT returned an invalid response")
            if message.get("type") == "error":
                raise ExternalServiceError("Gradium STT reported a transcription error")
            if message.get("type") == "text":
                transcript.append(message.get("text", ""))
            if "confidence" in message:
                try:
                    confidence = float(message["confidence"])
                except (TypeError, ValueError) as exc:
                    raise ExternalServiceError("Gradium STT returned invalid confidence data") from exc
        text = " ".join(transcript).strip()
        if not text:
            raise ExternalServiceError("Gradium STT returned no transcription")
        return {"text": text, "confidence": confidence}

    async def synthesize(self, text: str) -> tuple[bytes, str]:
        if not self.configured:
            raise ExternalServiceError("GRADIUM_API_KEY is not configured")

        payload = {
            "text": text,
            "voice_id": settings.gradium_voice_id,
            "model_name": "default",
            "output_format": "wav",
            "only_audio": True,
        }
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{self.base_url}/speech/tts",
                    json=payload,
                    headers={"x-api-key": self.api_key, "Content-Type": "application/json"},
                )
        except httpx.TimeoutException as exc:
            raise ExternalServiceError("Gradium TTS request timed out.") from exc
        except httpx.RequestError as exc:
            raise ExternalServiceError("Could not connect to Gradium TTS.") from exc
        if response.status_code >= 400:
            raise ExternalServiceError(f"Gradium TTS failed ({response.status_code})")
        content_type = response.headers.get("content-type", "audio/wav")
        return response.content, content_type
