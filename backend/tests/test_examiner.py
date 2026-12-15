import asyncio

from app.config import settings
from app.services.examiner import ExaminerService


def test_initial_fallback_question_matches_difficulty(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    examiner = ExaminerService()
    beginner = asyncio.run(examiner.first_question("Machine Learning", "Beginner"))
    advanced = asyncio.run(examiner.first_question("Machine Learning", "Advanced"))
    assert beginner.question != advanced.question
    assert "supervised" in beginner.question.lower()
    assert "bias-variance" in advanced.question.lower()


def test_fallback_question_does_not_repeat_existing_questions(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    examiner = ExaminerService()
    first = asyncio.run(examiner.first_question("DBMS", "Intermediate"))
    next_result = asyncio.run(examiner.next_question(
        "DBMS",
        "Intermediate",
        ["Normalization organizes relational schemas."],
        [first.question],
        60,
    ))
    assert next_result.question != first.question
    all_questions = [
        "What is a database table, and why are keys useful?",
        "Explain normalization and its trade-offs for relational schema design.",
        "Analyze how transaction isolation can cause anomalies and how to prevent them.",
    ]
    later = asyncio.run(examiner.next_question(
        "DBMS", "Intermediate", ["answer"] * 3, all_questions, 60
    ))
    assert later.question not in all_questions


def test_fallback_stays_unique_after_question_bank_is_exhausted(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    examiner = ExaminerService()
    asked = [
        "What is a database table, and why are keys useful?",
        "Explain normalization and its trade-offs for relational schema design.",
        "Analyze how transaction isolation can cause anomalies and how to prevent them.",
    ]
    first = asyncio.run(examiner.next_question("DBMS", "Advanced", ["a"] * 3, asked, 90))
    second = asyncio.run(examiner.next_question("DBMS", "Advanced", ["a"] * 4, asked + [first.question], 90))
    assert first.question not in asked
    assert second.question not in asked + [first.question]
