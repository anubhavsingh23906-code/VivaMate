import io
import wave

import av


SAMPLE_RATE = 24_000
MAX_AUDIO_DURATION_SECONDS = 300


class InvalidAudioError(ValueError):
    pass


def convert_to_gradium_wav(audio: bytes) -> bytes:
    if not audio:
        raise InvalidAudioError("The uploaded audio file is empty")

    try:
        with av.open(io.BytesIO(audio), mode="r") as container:
            audio_streams = [stream for stream in container.streams if stream.type == "audio"]
            if not audio_streams:
                raise InvalidAudioError("The uploaded file contains no audio stream")
            resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
            pcm_frames: list[bytes] = []
            sample_count = 0
            for frame in container.decode(audio=audio_streams[0].index):
                for converted in resampler.resample(frame):
                    pcm = converted.to_ndarray().tobytes()
                    sample_count += len(pcm) // 2
                    if sample_count > SAMPLE_RATE * MAX_AUDIO_DURATION_SECONDS:
                        raise InvalidAudioError("Recording exceeds the five-minute limit")
                    pcm_frames.append(pcm)
            for converted in resampler.resample(None):
                pcm = converted.to_ndarray().tobytes()
                sample_count += len(pcm) // 2
                if sample_count > SAMPLE_RATE * MAX_AUDIO_DURATION_SECONDS:
                    raise InvalidAudioError("Recording exceeds the five-minute limit")
                pcm_frames.append(pcm)
    except InvalidAudioError:
        raise
    except (av.error.FFmpegError, OSError, ValueError) as exc:
        raise InvalidAudioError("The uploaded audio could not be decoded") from exc

    if not pcm_frames:
        raise InvalidAudioError("The uploaded file contains no decodable audio")

    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(b"".join(pcm_frames))
    return output.getvalue()
