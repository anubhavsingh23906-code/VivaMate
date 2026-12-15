import logging
import json
import re

import httpx
from pydantic import ValidationError

from app.config import settings
from app.schemas.viva import Evaluation


STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for", "from",
    "give", "how", "in", "is", "it", "of", "on", "or", "the", "this", "to", "use", "what",
    "when", "why", "with", "you",
}
logger = logging.getLogger(__name__)


class EvaluatorService:
    async def evaluate(self, subject: str, difficulty: str, question: str, answer: str) -> Evaluation:
        if settings.llm_api_key:
            evaluation = await self._evaluate_with_llm(subject, difficulty, question, answer)
            if evaluation is not None:
                return evaluation
        return self._evaluate_heuristically(subject, question, answer)

    async def _evaluate_with_llm(
        self, subject: str, difficulty: str, question: str, answer: str
    ) -> Evaluation | None:
        payload = {
            "model": settings.llm_model,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "Evaluate a student's technical viva answer against the question. "
                        "Do not reward answer length by itself. Score technicalAccuracy, "
                        "conceptualUnderstanding, answerCompleteness, and communicationClarity "
                        "from 0 to 100. Distinguish unsupported or incorrect statements from "
                        "missing concepts. Assess clarity from organization, not accent or "
                        "speech-recognition quality. Return one JSON object with exactly these "
                        "keys: technicalAccuracy, conceptualUnderstanding, answerCompleteness, "
                        "communicationClarity, explanation, correctPoints, missingPoints, "
                        "missingConcepts, incorrectStatements, modelAnswer, "
                        "improvementSuggestions, suggestedFollowUp. Scores must be integers; "
                        "point fields must be arrays of strings."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Subject: {subject}\nDifficulty: {difficulty}\nQuestion: {question}\n"
                        f"Student answer (transcript): {answer}"
                    ),
                },
            ],
            "temperature": 0.1,
            "max_tokens": 900,
            "response_format": {"type": "json_object"},
        }
        try:
            async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
                response = await client.post(
                    f"{settings.llm_api_base.rstrip('/')}/chat/completions",
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {settings.llm_api_key}",
                        "Content-Type": "application/json",
                    },
                )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            return Evaluation.model_validate({**parsed, "method": "llm"})
        except (
            httpx.HTTPError,
            KeyError,
            IndexError,
            TypeError,
            ValueError,
            ValidationError,
        ) as exc:
            logger.warning(
                "llm_evaluation_fallback",
                extra={"reason_type": type(exc).__name__},
            )
            return None

    def _evaluate_heuristically(self, subject: str, question: str, answer: str) -> Evaluation:
        tokens = re.findall(r"[a-z0-9][a-z0-9-]*", answer.casefold())
        answer_terms = set(tokens)
        question_terms = {
            term for term in re.findall(r"[a-z0-9][a-z0-9-]*", question.casefold())
            if term not in STOP_WORDS and len(term) > 2
        }
        relevance = len(answer_terms & question_terms) / max(len(question_terms), 1)
        answer_lower = answer.casefold()
        sentences = [part.strip() for part in re.split(r"[.!?]+", answer) if part.strip()]
        has_example = any(phrase in answer_lower for phrase in ("for example", "for instance", "such as"))
        has_reasoning = any(phrase in answer_lower for phrase in ("because", "therefore", "this means", "which leads"))
        has_tradeoff = any(phrase in answer_lower for phrase in ("trade-off", "tradeoff", "limitation", "however", "whereas"))
        has_structure = any(phrase in answer_lower for phrase in ("first", "second", "finally", "in summary"))

        technical = min(65, round(25 + 40 * relevance))
        understanding = min(78, round(25 + 25 * relevance + 12 * has_reasoning + 10 * has_example + 6 * has_tradeoff))
        completeness = min(78, round(20 + 20 * relevance + 15 * has_example + 12 * has_reasoning + 11 * has_tradeoff))
        clarity = min(78, 35 + 12 * has_structure + 10 * (len(sentences) >= 2) + 10 * (len(sentences) >= 3))

        missing_concepts = []
        if relevance < 0.5:
            missing_concepts.append(f"Connect the answer to the key terms in the {subject} question.")
        if not has_example:
            missing_concepts.append("Add a concrete example or use case.")
        if not has_reasoning:
            missing_concepts.append("Explain why the concept works or matters.")
        if not has_tradeoff:
            missing_concepts.append("Mention a limitation, assumption, or trade-off.")

        missing_points = list(missing_concepts)
        suggestions = [
            "Structure the response as definition, explanation, and example.",
            "Verify technical claims and state assumptions explicitly.",
        ]
        model_answer = (
            f"For this {subject} question, define the relevant concept, explain its mechanism "
            "and purpose, then support the explanation with a correct example and relevant "
            "limitations."
        )
        return Evaluation(
            method="heuristic",
            technicalAccuracy=technical,
            conceptualUnderstanding=understanding,
            answerCompleteness=completeness,
            communicationClarity=clarity,
            explanation=(
                "Heuristic fallback evaluation: scores use limited text signals and cannot "
                "verify technical correctness. Configure a working LLM provider for substantive evaluation."
            ),
            correctPoints=[],
            missingPoints=missing_points,
            missingConcepts=missing_concepts,
            incorrectStatements=[],
            modelAnswer=model_answer,
            improvementSuggestions=suggestions,
            suggestedFollowUp=f"What is one limitation or edge case related to {subject}?",
        )
