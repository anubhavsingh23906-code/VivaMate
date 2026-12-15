from fastapi import APIRouter, HTTPException

from app.schemas.viva import AnswerCreate, AnswerResult, VivaCreate, VivaResult, VivaSession
from app.services.examiner import ExaminerService
from app.services.evaluator import EvaluatorService
from app.services.session_store import SessionExpiredError, SessionNotFoundError, SessionStore


router = APIRouter(prefix="/v1/vivas", tags=["vivas"])
sessions = SessionStore()
examiner = ExaminerService()
evaluator = EvaluatorService()


def average(values: list[int]) -> int:
    return round(sum(values) / len(values)) if values else 0


@router.post("", response_model=VivaSession, status_code=201)
async def create_viva(payload: VivaCreate) -> VivaSession:
    record = sessions.create(payload.subject, payload.difficulty, payload.duration)
    first = await examiner.first_question(payload.subject, payload.difficulty.value)
    record.current_question = first.question
    record.questions.append(first.question)
    return VivaSession(id=record.id, question=first.question, status="speaking")


@router.post("/{session_id}/answers", response_model=AnswerResult)
async def submit_answer(session_id: str, payload: AnswerCreate) -> AnswerResult:
    try:
        record = sessions.get(session_id)
    except SessionExpiredError as exc:
        raise HTTPException(status_code=410, detail="Viva session has expired") from exc
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Viva session not found") from exc
    if record.status == "ended":
        raise HTTPException(status_code=409, detail="Viva session has already ended")

    evaluation = await evaluator.evaluate(record.subject, record.difficulty.value, record.current_question, payload.text)
    try:
        sessions.get(session_id)
    except SessionExpiredError as exc:
        raise HTTPException(status_code=410, detail="Viva session has expired") from exc
    record.answers.append(payload.text)
    record.evaluations.append(evaluation)
    recent_scores = [
        sum((item.technicalAccuracy, item.conceptualUnderstanding, item.answerCompleteness, item.communicationClarity)) // 4
        for item in record.evaluations
    ]
    next_question = await examiner.next_question(
        record.subject,
        record.difficulty.value,
        record.answers,
        record.questions,
        average(recent_scores),
    )
    record.current_question = next_question.question
    record.questions.append(next_question.question)
    return AnswerResult(
        id=record.id,
        question=next_question.question,
        status="speaking",
        evaluation=evaluation,
        feedback="Answer evaluated. Your examiner is moving to the next topic.",
    )


@router.post("/{session_id}/end", response_model=VivaResult)
async def end_viva(session_id: str) -> VivaResult:
    try:
        record = sessions.end(session_id)
    except SessionExpiredError as exc:
        raise HTTPException(status_code=410, detail="Viva session has expired") from exc
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Viva session not found") from exc
    if not record.evaluations:
        return VivaResult(
            overall=0,
            technicalAccuracy=0,
            conceptualUnderstanding=0,
            answerCompleteness=0,
            communicationClarity=0,
            strengths=["You started a viva session."],
            weaknesses=["No answers were submitted for evaluation."],
            topicsToRevise=[record.subject],
            recommendations=["Complete at least one spoken answer before ending the viva."],
            evaluationMethod="heuristic",
        )

    technical = average([item.technicalAccuracy for item in record.evaluations])
    understanding = average([item.conceptualUnderstanding for item in record.evaluations])
    completeness = average([item.answerCompleteness for item in record.evaluations])
    clarity = average([item.communicationClarity for item in record.evaluations])
    overall = round((technical + understanding + completeness + clarity) / 4)
    methods = {item.method for item in record.evaluations}
    evaluation_method = methods.pop() if len(methods) == 1 else "mixed"
    strengths = []
    weaknesses = []
    if technical >= 75:
        strengths.append("Strong technical terminology and relevant facts.")
    else:
        weaknesses.append("Technical accuracy needs more precise definitions.")
    if understanding >= 75:
        strengths.append("Good conceptual explanation and reasoning.")
    else:
        weaknesses.append("Explain more of the 'why' behind concepts.")
    if completeness >= 75:
        strengths.append("Answers covered the topic in useful detail.")
    else:
        weaknesses.append("Use more structured examples and supporting details.")
    if clarity >= 75:
        strengths.append("Clear and understandable delivery.")
    else:
        weaknesses.append("Organize answers with a definition, explanation, and example.")
    for evaluation in record.evaluations:
        weaknesses.extend(evaluation.incorrectStatements)
        weaknesses.extend(evaluation.missingConcepts)
    weaknesses = list(dict.fromkeys(weaknesses))
    topics = list(dict.fromkeys(
        [record.subject]
        + [concept for item in record.evaluations for concept in item.missingConcepts]
    ))
    recommendations = list(dict.fromkeys(
        [suggestion for item in record.evaluations for suggestion in item.improvementSuggestions]
        + [
            "Review the concepts and trade-offs missed in the viva.",
            "Practice explaining each concept with a correct example.",
        ]
    ))

    return VivaResult(
        overall=overall,
        technicalAccuracy=technical,
        conceptualUnderstanding=understanding,
        answerCompleteness=completeness,
        communicationClarity=clarity,
        strengths=strengths or ["You made a clear attempt to explain the material."],
        weaknesses=weaknesses or ["Keep practicing to improve consistency across topics."],
        topicsToRevise=topics,
        recommendations=recommendations,
        evaluationMethod=evaluation_method,
    )
