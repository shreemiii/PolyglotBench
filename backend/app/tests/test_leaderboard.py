import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import leaderboard_service

client = TestClient(app)


@pytest.fixture(autouse=True)
def empty_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(leaderboard_service, "_CACHE", {})


def test_leaderboard_ranks_all_models() -> None:
    response = client.get("/leaderboard")
    assert response.status_code == 200
    body = response.json()
    assert len(body["languages"]) == 10
    assert body["unavailable_models"] == []
    assert len(body["leaderboard"]) == 4
    scores = [row["average_fairness_score"] for row in body["leaderboard"]]
    assert scores == sorted(scores, reverse=True)
    assert all(0 < score <= 100 for score in scores)


def test_equal_scores_share_a_rank() -> None:
    rows = client.get("/leaderboard").json()["leaderboard"]
    ranks = {row["model_id"]: row["rank"] for row in rows}
    assert ranks["gpt-4o"] == ranks["gpt-4o-mini"] == 1
    assert sorted(ranks.values()) == [1, 1, 3, 4]


def test_failed_model_is_reported_instead_of_scored_zero(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    real_count = leaderboard_service.count_tokens

    def flaky(text: str, model_id: str) -> int:
        if model_id == "xlm-roberta-base":
            raise RuntimeError("tokenizer unavailable")
        return real_count(text, model_id)

    monkeypatch.setattr(leaderboard_service, "count_tokens", flaky)
    body = client.get("/leaderboard").json()
    assert body["unavailable_models"] == ["xlm-roberta-base"]
    assert "xlm-roberta-base" not in [row["model_id"] for row in body["leaderboard"]]

    # The incomplete result must not be cached.
    monkeypatch.setattr(leaderboard_service, "count_tokens", real_count)
    assert client.get("/leaderboard").json()["unavailable_models"] == []


def test_samples_keep_their_accents() -> None:
    samples = dict(leaderboard_service.BENCHMARK_SAMPLES)
    assert "está" in samples["Spanish"]
    assert "façon" in samples["French"]
    assert "Künstliche" in samples["German"]
