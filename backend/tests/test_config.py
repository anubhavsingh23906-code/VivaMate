from app.config import Settings


def test_default_cors_includes_vite_8080_origins(monkeypatch):
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    origins = Settings(_env_file=None).cors_origin_list

    assert "http://localhost:8080" in origins
    assert "http://127.0.0.1:8080" in origins
