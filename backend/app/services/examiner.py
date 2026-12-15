import logging
import re
from dataclasses import dataclass

import httpx

from app.config import settings


QUESTION_BANK = {
    "Data Structures and Algorithms": [
        "Explain the difference between a stack and a queue, with a simple use for each.",
        "How do you analyze time complexity, and what does amortized time mean?",
        "Compare two approaches to a graph problem and discuss their complexity trade-offs.",
    ],
    "Data Structures & Algorithms": [
        "Explain the difference between a stack and a queue, with a simple use for each.",
        "How do you analyze time complexity, and what does amortized time mean?",
        "Compare two approaches to a graph problem and discuss their complexity trade-offs.",
    ],
    "Operating Systems": [
        "What is a process, and how does it differ from a program?",
        "How do processes and threads differ in resource use and communication?",
        "Analyze a deadlock scenario and explain a prevention or recovery strategy.",
    ],
    "DBMS": [
        "What is a database table, and why are keys useful?",
        "Explain normalization and its trade-offs for relational schema design.",
        "Analyze how transaction isolation can cause anomalies and how to prevent them.",
    ],
    "Computer Networks": [
        "What happens when a browser requests a web page?",
        "Explain the TCP handshake and how it establishes a reliable connection.",
        "Compare TCP and UDP for a latency-sensitive application and justify the choice.",
    ],
    "Computer Organization and Architecture": [
        "What is a processor cache, and how can it improve program performance?",
        "Explain instruction pipelining and the effect of a data hazard.",
        "Analyze how cache organization affects performance for different workloads.",
    ],
    "Machine Learning": [
        "How does supervised learning differ from unsupervised learning?",
        "Explain overfitting and how validation data helps detect it.",
        "Analyze the bias-variance trade-off and how it affects model selection.",
    ],
    "Python Programming": [
        "What is the difference between a list and a tuple in Python?",
        "Explain how Python generators differ from lists and when to use them.",
        "Analyze the risks of shared mutable state in Python and how to avoid them.",
    ],
    "C++ Programming": [
        "What is the difference between a pointer and a reference in C++?",
        "Explain RAII and how it manages resource lifetimes.",
        "Analyze move semantics and how they avoid unnecessary copies.",
    ],
    "Artificial Intelligence": [
        "What is an intelligent agent, and how does it interact with an environment?",
        "Compare uninformed and informed search strategies.",
        "Analyze a limitation of a search-based AI approach and a possible mitigation.",
    ],
}

DIFFICULTY_INDEX = {"Beginner": 0, "Intermediate": 1, "Advanced": 2}
FALLBACK_QUESTIONS = {
    "Beginner": [
        "Define a different core concept in {subject} and give a simple example.",
        "What problem does a key {subject} concept solve? Describe a basic use.",
        "Name one assumption behind a {subject} technique and explain it simply.",
    ],
    "Intermediate": [
        "How would you apply a different concept in {subject}, and what trade-off matters?",
        "Compare two related approaches in {subject} for a practical use case.",
        "What assumptions would you verify before applying this {subject} method?",
    ],
    "Advanced": [
        "Analyze a failure mode or performance trade-off in {subject}.",
        "How would you stress-test a {subject} design, and which edge case is most important?",
        "Compare two advanced {subject} strategies under competing constraints.",
    ],
}
logger = logging.getLogger(__name__)


@dataclass
class ExaminerResult:
    question: str
    follow_up: bool = False


def _normalize(question: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", question.casefold()).strip()


def _is_repeat(question: str, previous_questions: list[str]) -> bool:
    tokens = set(_normalize(question).split())
    for previous in previous_questions:
        normalized_previous = set(_normalize(previous).split())
        if tokens == normalized_previous:
            return True
        overlap = len(tokens & normalized_previous) / max(min(len(tokens), len(normalized_previous)), 1)
        if overlap >= 0.85:
            return True
    return False


class ExaminerService:
    async def first_question(self, subject: str, difficulty: str) -> ExaminerResult:
        bank = QUESTION_BANK.get(subject, [f"Explain a foundational concept in {subject}."])
        index = DIFFICULTY_INDEX.get(difficulty, 0)
        return ExaminerResult(bank[min(index, len(bank) - 1)])

    async def next_question(
        self,
        subject: str,
        difficulty: str,
        previous_answers: list[str],
        previous_questions: list[str],
        average_score: int,
    ) -> ExaminerResult:
        if settings.llm_api_key:
            answer_context = "\n".join(f"Student answer: {answer}" for answer in previous_answers[-3:])
            question_context = "\n".join(f"Previously asked: {question}" for question in previous_questions)
            prompt = (
                f"You are a university viva examiner in {subject} at {difficulty} difficulty. "
                f"The student's recent average is {average_score}/100. Ask exactly one concise, "
                "technically relevant adaptive question. Do not repeat or paraphrase any previous "
                f"question.\n{question_context}\n{answer_context}"
            )
            generated = await self._generate_llm(prompt, previous_questions)
            if generated and not _is_repeat(generated, previous_questions):
                return ExaminerResult(generated, True)

        bank = QUESTION_BANK.get(subject, [f"Explain a foundational concept in {subject}."])
        difficulty_index = DIFFICULTY_INDEX.get(difficulty, 0)
        if average_score >= 80:
            target_index = min(2, difficulty_index + 1)
        elif average_score < 55:
            target_index = max(0, difficulty_index - 1)
        else:
            target_index = difficulty_index
        previous = {_normalize(item) for item in previous_questions}
        ordered_indices = sorted(range(len(bank)), key=lambda index: (abs(index - target_index), index))
        for index in ordered_indices:
            if _normalize(bank[index]) not in previous:
                return ExaminerResult(bank[index], True)

        fallback_bank = FALLBACK_QUESTIONS.get(difficulty, FALLBACK_QUESTIONS["Beginner"])
        for fallback in fallback_bank:
            candidate = fallback.format(subject=subject)
            if not _is_repeat(candidate, previous_questions):
                return ExaminerResult(candidate, True)
        template = fallback_bank[len(previous_questions) % len(fallback_bank)]
        candidate = template.format(subject=subject)
        candidate = f"{candidate} Consider a new case ({len(previous_questions)})."
        return ExaminerResult(candidate, True)

    async def _generate_llm(self, prompt: str, previous_questions: list[str]) -> str | None:
        headers = {"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"}
        payload = {
            "model": settings.llm_model,
            "messages": [
                {"role": "system", "content": "You ask accurate, concise viva questions. Respond with only the question."},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.4,
            "max_tokens": 120,
        }
        try:
            async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
                response = await client.post(
                    f"{settings.llm_api_base.rstrip('/')}/chat/completions",
                    json=payload,
                    headers=headers,
                )
            if response.status_code >= 400:
                logger.warning(
                    "llm_question_generation_fallback",
                    extra={"status_code": response.status_code},
                )
                return None
            content = response.json()["choices"][0]["message"]["content"].strip()
            normalized = _normalize(content)
            if not normalized or normalized in {_normalize(item) for item in previous_questions}:
                return None
            return re.sub(r"\s+", " ", content).strip()[:600]
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
            logger.warning(
                "llm_question_generation_fallback",
                extra={"reason_type": type(exc).__name__},
            )
            return None
