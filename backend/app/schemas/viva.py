from enum import Enum
from typing import Literal
from pydantic import BaseModel, Field


class Difficulty(str, Enum):
    beginner = "Beginner"
    intermediate = "Intermediate"
    advanced = "Advanced"


class VivaCreate(BaseModel):
    subject: str = Field(min_length=2, max_length=100)
    difficulty: Difficulty
    duration: Literal[5, 10, 15]


class VivaSession(BaseModel):
    id: str
    question: str
    status: Literal["listening", "thinking", "speaking", "ready", "ended"]
    session_status: str = "active"


class AnswerCreate(BaseModel):
    text: str = Field(min_length=1, max_length=10000)


class Evaluation(BaseModel):
    method: Literal["llm", "heuristic"] = "heuristic"
    technicalAccuracy: int = Field(ge=0, le=100)
    conceptualUnderstanding: int = Field(ge=0, le=100)
    answerCompleteness: int = Field(ge=0, le=100)
    communicationClarity: int = Field(ge=0, le=100)
    explanation: str
    correctPoints: list[str]
    missingPoints: list[str]
    missingConcepts: list[str]
    incorrectStatements: list[str]
    modelAnswer: str
    improvementSuggestions: list[str]
    suggestedFollowUp: str


class AnswerResult(BaseModel):
    id: str
    question: str
    status: Literal["listening", "thinking", "speaking", "ready", "ended"]
    evaluation: Evaluation
    feedback: str


class VivaResult(BaseModel):
    overall: int = Field(ge=0, le=100)
    technicalAccuracy: int = Field(ge=0, le=100)
    conceptualUnderstanding: int = Field(ge=0, le=100)
    answerCompleteness: int = Field(ge=0, le=100)
    communicationClarity: int = Field(ge=0, le=100)
    strengths: list[str]
    weaknesses: list[str]
    topicsToRevise: list[str]
    recommendations: list[str]
    evaluationMethod: Literal["llm", "heuristic", "mixed"]
