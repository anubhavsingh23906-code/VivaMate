from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.routes.viva import examiner, sessions


client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_frontend_origin_can_call_api():
    response = client.options(
        "/v1/vivas",
        headers={
            "Origin": "http://localhost:8080",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:8080"


def test_create_answer_and_end(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    created = client.post("/v1/vivas", json={"subject": "DBMS", "difficulty": "Intermediate", "duration": 5})
    assert created.status_code == 201
    session = created.json()
    assert session["question"]

    answered = client.post(
        f"/v1/vivas/{session['id']}/answers",
        json={"text": "Normalization reduces redundancy in a relational schema by organizing attributes and keys."},
    )
    assert answered.status_code == 200
    assert answered.json()["question"]
    evaluation = answered.json()["evaluation"]
    assert evaluation["method"] == "heuristic"
    assert "Heuristic fallback" in evaluation["explanation"]
    assert all(0 <= evaluation[key] <= 100 for key in (
        "technicalAccuracy", "conceptualUnderstanding", "answerCompleteness", "communicationClarity"
    ))
    assert "missingConcepts" in evaluation
    assert "incorrectStatements" in evaluation
    assert "improvementSuggestions" in evaluation

    ended = client.post(f"/v1/vivas/{session['id']}/end")
    assert ended.status_code == 200
    report = ended.json()
    assert 0 <= report["overall"] <= 100
    assert report["topicsToRevise"][0] == "DBMS"
    assert report["evaluationMethod"] == "heuristic"


def test_create_viva_returns_first_question_without_waiting_for_llm(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "configured")

    async def unexpected_llm_call(*args, **kwargs):
        raise AssertionError("Session startup must not wait for question generation")

    monkeypatch.setattr(examiner, "_generate_llm", unexpected_llm_call)
    created = client.post(
        "/v1/vivas",
        json={"subject": "DBMS", "difficulty": "Intermediate", "duration": 5},
    )

    assert created.status_code == 201
    assert created.json()["question"] == "Explain normalization and its trade-offs for relational schema design."


def test_invalid_subject_and_duration():
    assert client.post("/v1/vivas", json={"subject": "", "difficulty": "Beginner", "duration": 5}).status_code == 422
    assert client.post("/v1/vivas", json={"subject": "DBMS", "difficulty": "Expert", "duration": 5}).status_code == 422
    assert client.post("/v1/vivas", json={"subject": "DBMS", "difficulty": "Beginner", "duration": 20}).status_code == 422


def test_missing_and_ended_session():
    assert client.post("/v1/vivas/missing/answers", json={"text": "A valid answer"}).status_code == 404
    created = client.post("/v1/vivas", json={"subject": "OS", "difficulty": "Beginner", "duration": 5}).json()
    assert client.post(f"/v1/vivas/{created['id']}/end").status_code == 200
    assert client.post(f"/v1/vivas/{created['id']}/answers", json={"text": "A later answer"}).status_code == 409


def test_duration_expiry_blocks_answers_but_allows_final_report():
    created = client.post("/v1/vivas", json={"subject": "DBMS", "difficulty": "Beginner", "duration": 5}).json()
    record = sessions.get(created["id"])
    record.duration_expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)

    expired = client.post(f"/v1/vivas/{created['id']}/answers", json={"text": "Answer before expiry"})
    assert expired.status_code == 410
    assert expired.json()["detail"] == "Viva session has expired"

    report = client.post(f"/v1/vivas/{created['id']}/end")
    assert report.status_code == 200
    assert report.json()["evaluationMethod"] == "heuristic"
