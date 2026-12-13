import sqlite3
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.db import connect, get_db, init_db
from app.main import create_app


def add_user(conn, email="a@example.com"):
    conn.execute("INSERT INTO users (email, password_hash) VALUES (?, ?)", (email, "hash"))
    conn.commit()


def count_users(path):
    conn = connect(path)
    try:
        return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    finally:
        conn.close()


def test_startup_replaces_existing_database(settings):
    settings.db_path.parent.mkdir(parents=True)
    old = sqlite3.connect(settings.db_path)
    old.execute("CREATE TABLE leftover (x)")
    old.commit()
    old.close()

    with TestClient(create_app(settings)):
        conn = connect(settings.db_path)
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        conn.close()
    assert "leftover" not in tables
    assert "users" in tables


def test_restart_starts_empty(settings):
    with TestClient(create_app(settings)):
        conn = connect(settings.db_path)
        add_user(conn)
        conn.close()
        assert count_users(settings.db_path) == 1
    with TestClient(create_app(settings)):
        assert count_users(settings.db_path) == 0


def test_users_schema(tmp_path):
    path = tmp_path / "s.db"
    init_db(path)
    conn = connect(path)
    columns = {r["name"]: r for r in conn.execute("PRAGMA table_info(users)")}
    assert set(columns) == {"id", "email", "password_hash", "created_at"}
    assert columns["email"]["notnull"] == 1
    assert columns["password_hash"]["notnull"] == 1

    add_user(conn, "Someone@Example.com")
    row = conn.execute("SELECT * FROM users").fetchone()
    assert row["id"] == 1
    assert row["created_at"].endswith("Z")
    with pytest.raises(sqlite3.IntegrityError):
        add_user(conn, "someone@example.com")  # emails are unique, ignoring case
    conn.close()


def test_get_db_dependency(client, settings):
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(settings=settings)))
    dependency = get_db(request)
    conn = next(dependency)
    assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
    dependency.close()  # runs the finally block, closing the connection
    with pytest.raises(sqlite3.ProgrammingError):
        conn.execute("SELECT 1")
