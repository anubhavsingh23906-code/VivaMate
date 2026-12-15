import logging

from fastapi import APIRouter, HTTPException, UploadFile, File, Response
from pydantic import BaseModel, Field

from app.services.audio import InvalidAudioError, convert_to_gradium_wav
from app.services.gradium import ExternalServiceError, GradiumService


router = APIRouter(prefix="/v1", tags=["speech"])
logger = logging.getLogger(__name__)
gradium = GradiumService()
MAX_AUDIO_BYTES = 15 * 1024 * 1024
SUPPORTED_AUDIO_TYPES = {"audio/wav", "audio/x-wav", "audio/ogg", "audio/webm", "video/webm", "audio/mp4"}


class SynthesisRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


@router.post("/speech/transcriptions")
async def transcribe_audio(file: UploadFile = File(...)):
    try:
        content_type = (file.content_type or "").split(";", 1)[0].strip().lower()
        if content_type not in SUPPORTED_AUDIO_TYPES:
            raise HTTPException(status_code=415, detail="Unsupported audio type. Upload WAV, Ogg Opus, WebM/Opus, or MP4 audio.")
        audio = await file.read(MAX_AUDIO_BYTES + 1)
        if len(audio) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Audio upload exceeds the 15 MB limit")
        try:
            wav_audio = convert_to_gradium_wav(audio)
        except InvalidAudioError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        result = await gradium.transcribe(wav_audio, "audio/wav")
        logger.info(
            "speech_transcription_completed",
            extra={"audio_size_bytes": len(audio), "content_type": content_type},
        )
    except ExternalServiceError as exc:
        logger.warning("speech_transcription_failed", extra={"reason": str(exc)})
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    finally:
        await file.close()
    return result


@router.post("/speech/tts")
async def synthesize(payload: SynthesisRequest):
    try:
        audio, content_type = await gradium.synthesize(payload.text)
    except ExternalServiceError as exc:
        logger.warning("speech_synthesis_failed", extra={"reason": str(exc)})
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    logger.info("speech_synthesis_completed", extra={"audio_size_bytes": len(audio)})
    return Response(content=audio, media_type=content_type)
