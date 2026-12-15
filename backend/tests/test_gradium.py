import asyncio

import httpx
import pytest

from app.config import settings
from app.services.evaluator import EvaluatorService
from app.services.gradium import ExternalServiceError, GradiumService


class FakeResponse:
    def __init__(self, status_code=200, *, text="", content=b"", headers=None):
        self.status_code = status_code
        self.text = text
        self.content = content
        self.headers = headers or {}


def install_fake_gradium_client(monkeypatch, response, observed):
    class Client:
        def __init__(self, **kwargs):
            observed["timeout"] = kwargs["timeout"]

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, url, **kwargs):
            observed["url"] = url
            observed.update(kwargs)
            return response

    monkeypatch.setattr("app.services.gradium.httpx.AsyncClient", Client)


def test_gradium_stt_posts_normalized_wav_and_parses_ndjson(monkeypatch):
    observed = {}
    install_fake_gradium_client(
        monkeypatch,
        FakeResponse(
            text='{"type":"text","text":"hello"}\n{"type":"text","text":"world"}\n',
        ),
        observed,
    )
    service = GradiumService()
    service.api_key = "test-key"
    service.base_url = "https://gradium.test/api"

    result = asyncio.run(service.transcribe(b"wav-data", "audio/wav"))

    assert result == {"text": "hello world", "confidence": None}
    assert observed["url"] == "https://gradium.test/api/speech/asr"
    assert observed["params"]["json_config"] == '{"language": "any", "delay_in_frames": 10}'
    assert observed["content"] == b"wav-data"
    assert observed["headers"] == {"x-api-key": "test-key", "Content-Type": "audio/wav"}
    assert observed["timeout"] == 60


@pytest.mark.parametrize(
    ("operation", "response", "error"),
    [
        ("transcribe", FakeResponse(status_code=401), "Gradium STT failed (401)"),
        ("transcribe", FakeResponse(text='{"type":"error"}\n'), "Gradium STT reported a transcription error"),
        ("synthesize", FakeResponse(status_code=503), "Gradium TTS failed (503)"),
    ],
)
def test_gradium_provider_failures_are_reported(monkeypatch, operation, response, error):
    observed = {}
    install_fake_gradium_client(monkeypatch, response, observed)
    service = GradiumService()
    service.api_key = "test-key"

    async def run():
        if operation == "transcribe":
            await service.transcribe(b"wav-data", "audio/wav")
        else:
            await service.synthesize("question")

    with pytest.raises(ExternalServiceError) as exc_info:
        asyncio.run(run())
    assert str(exc_info.value) == error


def test_gradium_tts_posts_documented_payload_and_returns_audio(monkeypatch):
    observed = {}
    install_fake_gradium_client(
        monkeypatch,
        FakeResponse(content=b"wav-data", headers={"content-type": "audio/wav"}),
        observed,
    )
    service = GradiumService()
    service.api_key = "test-key"
    service.base_url = "https://gradium.test/api"

    audio, content_type = asyncio.run(service.synthesize("Question?"))

    assert audio == b"wav-data"
    assert content_type == "audio/wav"
    assert observed["url"] == "https://gradium.test/api/speech/tts"
    assert observed["json"] == {
        "text": "Question?",
        "voice_id": settings.gradium_voice_id,
        "model_name": "default",
        "output_format": "wav",
        "only_audio": True,
    }
    assert observed["headers"] == {"x-api-key": "test-key", "Content-Type": "application/json"}


@pytest.mark.parametrize("operation", ["transcribe", "synthesize"])
def test_gradium_timeout_is_reported_as_service_error(monkeypatch, operation):
    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            raise httpx.ReadTimeout("upstream timeout")

    monkeypatch.setattr("app.services.gradium.httpx.AsyncClient", lambda **_kwargs: Client())
    service = GradiumService()
    service.api_key = "test-key"

    async def run():
        if operation == "transcribe":
            await service.transcribe(b"audio", "audio/wav")
        else:
            await service.synthesize("question")

    with pytest.raises(ExternalServiceError, match="timed out"):
        asyncio.run(run())


def test_llm_timeout_uses_explicit_heuristic_fallback(monkeypatch):
    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            raise httpx.ConnectTimeout("provider unavailable")

    monkeypatch.setattr(settings, "llm_api_key", "test-key")
    monkeypatch.setattr("app.services.evaluator.httpx.AsyncClient", lambda **_kwargs: Client())
    result = asyncio.run(EvaluatorService().evaluate(
        "Machine Learning", "Beginner", "What is supervised learning?", "Learning from labeled data."
    ))
    assert result.method == "heuristic"
    assert "Heuristic fallback" in result.explanation
