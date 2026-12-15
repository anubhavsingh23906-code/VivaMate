import io
import wave
from fractions import Fraction

import av
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import speech
from app.services.audio import InvalidAudioError, convert_to_gradium_wav
from app.services.gradium import GradiumService


client = TestClient(app)


def wav_bytes(seconds: float = 0.1) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(24_000)
        wav.writeframes(b"\x00\x00" * int(24_000 * seconds))
    return output.getvalue()


def test_audio_is_normalized_to_gradium_wav():
    converted = convert_to_gradium_wav(wav_bytes())
    with wave.open(io.BytesIO(converted), "rb") as wav:
        assert wav.getnchannels() == 1
        assert wav.getsampwidth() == 2
        assert wav.getframerate() == 24_000
        assert wav.getnframes() > 0


@pytest.mark.parametrize("container_format", ["ogg", "webm"])
def test_opus_recording_formats_are_decoded_to_gradium_wav(container_format):
    output = io.BytesIO()
    container = av.open(output, mode="w", format=container_format)
    stream = container.add_stream("libopus", rate=48_000)
    stream.layout = "mono"
    frame = av.AudioFrame(format="s16", layout="mono", samples=4_800)
    frame.planes[0].update(bytes(9_600))
    frame.sample_rate = 48_000
    frame.pts = 0
    frame.time_base = Fraction(1, 48_000)
    for packet in stream.encode(frame):
        container.mux(packet)
    for packet in stream.encode():
        container.mux(packet)
    container.close()

    converted = convert_to_gradium_wav(output.getvalue())
    with wave.open(io.BytesIO(converted), "rb") as wav:
        assert wav.getframerate() == 24_000
        assert wav.getnchannels() == 1
        assert wav.getnframes() > 0


@pytest.mark.parametrize("data", [b"", b"not an audio file"])
def test_invalid_audio_is_rejected(data):
    with pytest.raises(InvalidAudioError):
        convert_to_gradium_wav(data)


def test_audio_duration_is_limited(monkeypatch):
    monkeypatch.setattr("app.services.audio.MAX_AUDIO_DURATION_SECONDS", 0)
    with pytest.raises(InvalidAudioError, match="five-minute limit"):
        convert_to_gradium_wav(wav_bytes())


def test_transcription_rejects_unsupported_mime_and_oversized_upload(monkeypatch):
    unsupported = client.post(
        "/v1/speech/transcriptions",
        files={"file": ("answer.bin", b"data", "application/octet-stream")},
    )
    assert unsupported.status_code == 415

    monkeypatch.setattr(speech, "MAX_AUDIO_BYTES", 10)
    oversized = client.post(
        "/v1/speech/transcriptions",
        files={"file": ("answer.wav", wav_bytes(), "audio/wav")},
    )
    assert oversized.status_code == 413


def test_transcription_rejects_empty_audio_before_calling_gradium(monkeypatch):
    async def unexpected_transcription(*_args, **_kwargs):
        raise AssertionError("Empty audio must not be sent to Gradium")

    monkeypatch.setattr(speech.gradium, "transcribe", unexpected_transcription)
    response = client.post(
        "/v1/speech/transcriptions",
        files={"file": ("answer.wav", b"", "audio/wav")},
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "The uploaded audio file is empty"


def test_transcription_sends_normalized_wav_and_surfaces_missing_credentials(monkeypatch):
    observed = {}

    async def fake_transcribe(audio, content_type):
        observed["content_type"] = content_type
        with wave.open(io.BytesIO(audio), "rb") as wav:
            observed["sample_rate"] = wav.getframerate()
        return {"text": "transcribed answer", "confidence": None}

    monkeypatch.setattr(speech.gradium, "transcribe", fake_transcribe)
    response = client.post(
        "/v1/speech/transcriptions",
        files={"file": ("answer.wav", wav_bytes(), "audio/wav")},
    )
    assert response.status_code == 200
    assert response.json()["text"] == "transcribed answer"
    assert observed == {"content_type": "audio/wav", "sample_rate": 24_000}

    monkeypatch.setattr(
        speech.gradium,
        "transcribe",
        GradiumService.transcribe.__get__(speech.gradium, GradiumService),
    )
    monkeypatch.setattr(speech.gradium, "api_key", "")
    missing = client.post(
        "/v1/speech/transcriptions",
        files={"file": ("answer.wav", wav_bytes(), "audio/wav")},
    )
    assert missing.status_code == 503
    assert missing.json()["detail"] == "GRADIUM_API_KEY is not configured"
