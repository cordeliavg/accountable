from conftest import LOCAL
from fastapi.testclient import TestClient

from accountable.main import create_app


def test_health():
    client = TestClient(create_app(), base_url=LOCAL)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
