from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, Settings
from app.main import create_app


def test_root_serves_index(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "home" in response.text


def test_unknown_page_serves_404_page(client):
    response = client.get("/no-such-page")
    assert response.status_code == 404
    assert "not found page" in response.text


def test_api_works_without_frontend_build(settings, tmp_path):
    settings = replace(settings, static_dir=tmp_path / "missing")
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/health").status_code == 200
        assert c.get("/").status_code == 404


EXPORT = REPO_ROOT / "frontend" / "out"


@pytest.mark.skipif(not (EXPORT / "index.html").is_file(), reason="frontend not built")
def test_serves_real_frontend_export(tmp_path):
    settings = replace(
        Settings.from_env(), static_dir=EXPORT, db_path=tmp_path / "real.db"
    )
    with TestClient(create_app(settings)) as c:
        page = c.get("/")
        assert page.status_code == 200
        assert "Mutual Non-Disclosure Agreement" in page.text
