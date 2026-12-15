import asyncio
import json

from app.config import settings
from app.services.evaluator import EvaluatorService


def test_heuristic_does_not_reward_irrelevant_length(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    evaluator = EvaluatorService()
    answer = " ".join(["unrelated"] * 400)
    result = asyncio.run(evaluator.evaluate(
        "Machine Learning",
        "Advanced",
        "Explain overfitting and validation data.",
        answer,
    ))
    assert result.method == "heuristic"
    assert result.technicalAccuracy <= 30
    assert result.conceptualUnderstanding <= 40
    assert "Heuristic fallback" in result.explanation


def test_llm_evaluation_is_structured_and_pydantic_validated(monkeypatch):
    class Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": json.dumps({
                "technicalAccuracy": 80,
                "conceptualUnderstanding": 75,
                "answerCompleteness": 70,
                "communicationClarity": 85,
                "explanation": "Mostly correct explanation.",
                "correctPoints": ["Identified validation data."],
                "missingPoints": ["Discussed no limitations."],
                "missingConcepts": ["Regularization"],
                "incorrectStatements": [],
                "modelAnswer": "A clear answer with an example.",
                "improvementSuggestions": ["Describe regularization."],
                "suggestedFollowUp": "How does regularization help?",
            })}}]}

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, _url, *, json, headers):
            assert json["response_format"] == {"type": "json_object"}
            assert headers["Authorization"] == "Bearer test-token"
            return Response()

    monkeypatch.setattr(settings, "llm_api_key", "test-token")
    monkeypatch.setattr("app.services.evaluator.httpx.AsyncClient", lambda **_kwargs: Client())
    result = asyncio.run(EvaluatorService().evaluate(
        "Machine Learning", "Intermediate", "Explain overfitting.", "It fits noise."
    ))
    assert result.method == "llm"
    assert result.missingConcepts == ["Regularization"]
    assert result.technicalAccuracy == 80


def test_invalid_llm_scores_fall_back_with_explicit_label(monkeypatch):
    class Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": json.dumps({
                "technicalAccuracy": 150,
            })}}]}

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            return Response()

    monkeypatch.setattr(settings, "llm_api_key", "test-token")
    monkeypatch.setattr("app.services.evaluator.httpx.AsyncClient", lambda **_kwargs: Client())
    result = asyncio.run(EvaluatorService().evaluate(
        "DBMS", "Beginner", "What is normalization?", "Normalization reduces repeated data."
    ))
    assert result.method == "heuristic"
    assert "Heuristic fallback" in result.explanation
