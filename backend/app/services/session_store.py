from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import uuid4

from app.config import settings
from app.schemas.viva import Difficulty, Evaluation


class SessionNotFoundError(KeyError):
    pass


class SessionExpiredError(KeyError):
    pass


class VivaSessionRecord:
    def __init__(self, subject: str, difficulty: Difficulty, duration: int) -> None:
        self.id = str(uuid4())
        self.subject = subject
        self.difficulty = difficulty
        self.duration = duration
        self.created_at = datetime.now(timezone.utc)
        self.duration_expires_at = self.created_at + timedelta(minutes=duration)
        self.expires_at = self.created_at + timedelta(minutes=settings.session_ttl_minutes)
        self.status: Literal["active", "ended", "expired"] = "active"
        self.current_question = ""
        self.answers: list[str] = []
        self.questions: list[str] = []
        self.evaluations: list[Evaluation] = []


class SessionStore:
    def __init__(self) -> None:
        self._sessions: dict[str, VivaSessionRecord] = {}

    def create(self, subject: str, difficulty: Difficulty, duration: int) -> VivaSessionRecord:
        record = VivaSessionRecord(subject, difficulty, duration)
        self._sessions[record.id] = record
        return record

    def get(self, session_id: str) -> VivaSessionRecord:
        record = self._sessions.get(session_id)
        if record is None:
            raise SessionNotFoundError(session_id)
        if record.expires_at < datetime.now(timezone.utc):
            record.status = "expired"
            raise SessionExpiredError(session_id)
        if record.duration_expires_at <= datetime.now(timezone.utc):
            record.status = "expired"
            raise SessionExpiredError(session_id)
        return record

    def end(self, session_id: str) -> VivaSessionRecord:
        record = self._sessions.get(session_id)
        if record is None:
            raise SessionNotFoundError(session_id)
        now = datetime.now(timezone.utc)
        if record.expires_at < now:
            record.status = "expired"
            raise SessionExpiredError(session_id)
        if record.status == "active":
            record.status = "ended"
        return record
