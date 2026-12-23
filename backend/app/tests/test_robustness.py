from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.api import common
from app.core.config import MAX_COMPARE_TEXTS, MAX_TEXT_LENGTH, normalize_database_url
from app.main import app

client = TestClient(app)
MODELS = ["gpt-4o-mini"]


@pytest.mark.parametrize("path", ["/analyze", "/export", "/submissions/from-analysis"])
def test_too_long_text_returns_400(path: str) -> None:
    response = client.post(
        path, json={"text": "a" * (MAX_TEXT_LENGTH + 1), "model_ids": MODELS}
    )
    assert response.status_code == 400
    assert "characters or fewer" in response.json()["detail"]


def test_longest_allowed_text_is_accepted() -> None:
    response = client.post(
        "/analyze", json={"text": ("word " * MAX_TEXT_LENGTH)[:MAX_TEXT_LENGTH], "model_ids": MODELS}
    )
    assert response.status_code == 200


def test_too_many_compare_texts_returns_400() -> None:
    response = client.post(
        "/compare", json={"texts": ["hi"] * (MAX_COMPARE_TEXTS + 1), "model_ids": MODELS}
    )
    assert response.status_code == 400


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/analyze", {"text": "hello"}),
        ("/export", {"text": "hello"}),
        ("/compare", {"texts": ["hello"]}),
        ("/submissions/from-analysis", {"text": "hello"}),
    ],
)
def test_internal_errors_are_not_shown_to_clients(
    monkeypatch: pytest.MonkeyPatch, path: str, body: dict
) -> None:
    def fail(**_: object) -> None:
        raise RuntimeError("secret internal path /srv/app")

    monkeypatch.setattr(common, "analyze_text_against_models", fail)
    response = client.post(path, json={**body, "model_ids": MODELS})
    assert response.status_code == 500
    assert "secret" not in response.text


def test_special_token_text_can_be_analyzed() -> None:
    response = client.post("/analyze", json={"text": "hi <|endoftext|>", "model_ids": MODELS})
    assert response.status_code == 200


def test_submission_time_is_labelled_utc_and_newest_is_first() -> None:
    created = [
        client.post(
            "/submissions/from-analysis", json={"text": f"sample {i}", "model_ids": MODELS}
        ).json()
        for i in range(2)
    ]
    timestamp = datetime.fromisoformat(created[1]["created_at"].replace("Z", "+00:00"))
    assert timestamp.tzinfo is not None
    assert abs(datetime.now(timezone.utc) - timestamp) < timedelta(minutes=1)

    listed = client.get("/submissions").json()["submissions"]
    assert [item["id"] for item in listed[:2]] == [created[1]["id"], created[0]["id"]]


def test_csv_export_includes_language() -> None:
    response = client.post(
        "/export",
        json={"text": "यह हिंदी में एक वाक्य है", "model_ids": MODELS, "format": "csv"},
    )
    header, row = response.text.strip().splitlines()
    assert dict(zip(header.split(","), row.split(",")))["language_detected"] == "hi"


def test_postgres_urls_use_the_installed_driver() -> None:
    expected = "postgresql+psycopg2://u:p@h/db"
    assert normalize_database_url("postgres://u:p@h/db") == expected
    assert normalize_database_url("postgresql://u:p@h/db") == expected
    assert normalize_database_url(expected) == expected
    assert normalize_database_url("sqlite:///./x.db") == "sqlite:///./x.db"
