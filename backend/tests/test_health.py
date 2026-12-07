"""The health check: open to anyone, so Render can check the service, and it says nothing else (R47, R54)."""

from conftest import LOCAL, settings_for
from fastapi.testclient import TestClient

from accountable.main import create_app


def test_health_answers_ok_and_nothing_else_without_signing_in(db_path):
    with TestClient(create_app(settings_for(db_path, test_mode=False)), base_url=LOCAL) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}
