from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    static = tmp_path / "static"
    static.mkdir()
    (static / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (static / "404.html").write_text("<html>not found page</html>", encoding="utf-8")
    return Settings(db_path=tmp_path / "data" / "test.db", static_dir=static)


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    # The with block runs the lifespan, which builds the database.
    with TestClient(create_app(settings)) as c:
        yield c
