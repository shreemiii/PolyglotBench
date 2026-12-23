import logging
from threading import Lock

from app.core.config import DEFAULT_BASELINE_MODEL
from app.core.model_registry import get_model, list_models
from app.schemas.leaderboard import LeaderboardResponse, LeaderboardRow
from app.services.metrics_service import calculate_fairness_score, calculate_token_multiplier
from app.services.tokenizer_service import count_tokens

logger = logging.getLogger(__name__)

BENCHMARK_SAMPLES: list[tuple[str, str]] = [
    (
        "English",
        "Artificial intelligence is changing how people build software.",
    ),
    (
        "Hindi",
        "कृत्रिम बुद्धिमत्ता सॉफ्टवेयर बनाने के तरीके को बदल रही है।",
    ),
    (
        "Arabic",
        "الذكاء الاصطناعي يغير طريقة بناء البرمجيات.",
    ),
    (
        "Tamil",
        "செயற்கை நுண்ணறிவு மென்பொருள் உருவாக்கும் முறையை மாற்றுகிறது.",
    ),
    (
        "Chinese",
        "人工智能正在改变人们构建软件的方式。",
    ),
    (
        "Japanese",
        "人工知能は人々のソフトウェア開発の方法を変えています。",
    ),
    (
        "Korean",
        "인공지능은 사람들이 소프트웨어를 만드는 방식을 바꾸고 있습니다.",
    ),
    (
        "Spanish",
        "La inteligencia artificial está cambiando cómo las personas crean software.",
    ),
    (
        "French",
        "L'intelligence artificielle transforme la façon dont les gens créent des logiciels.",
    ),
    (
        "German",
        "Künstliche Intelligenz verändert, wie Menschen Software entwickeln.",
    ),
]


# The samples are fixed, so a complete result never changes while the server runs.
_CACHE: dict[str, LeaderboardResponse] = {}
_CACHE_LOCK = Lock()


def _average_fairness(model_id: str, baseline_counts: list[int]) -> float:
    scores = [
        calculate_fairness_score(
            calculate_token_multiplier(count_tokens(text, model_id), baseline_count)
        )
        for (_, text), baseline_count in zip(BENCHMARK_SAMPLES, baseline_counts)
    ]
    return round(sum(scores) / len(scores), 4)


def _build_leaderboard(baseline: str) -> LeaderboardResponse:
    # If the baseline itself fails there is nothing to compare against, so let it raise.
    baseline_counts = [count_tokens(text, baseline) for _, text in BENCHMARK_SAMPLES]

    models = list_models()
    averages: list[tuple[float, dict[str, object]]] = []
    unavailable: list[str] = []
    for model in models:
        try:
            averages.append((_average_fairness(model["id"], baseline_counts), model))
        except RuntimeError:
            # Never score a failure as 0: that would look like a real, terrible result.
            logger.exception("Leaderboard skipped model %s", model["id"])
            unavailable.append(model["id"])

    averages.sort(key=lambda item: (-item[0], item[1]["id"]))
    scores = [score for score, _ in averages]
    rows = [
        # Equal scores share a rank (1, 1, 3, ...).
        LeaderboardRow(
            rank=scores.index(score) + 1,
            model_id=model["id"],
            display_name=model["display_name"],
            average_fairness_score=score,
        )
        for score, model in averages
    ]

    return LeaderboardResponse(
        languages=[language for language, _ in BENCHMARK_SAMPLES],
        models=[model["id"] for model in models],
        baseline_model_id=baseline,
        leaderboard=rows,
        unavailable_models=unavailable,
    )


def generate_fairness_leaderboard(
    baseline_model_id: str | None = None,
) -> LeaderboardResponse:
    baseline = baseline_model_id or DEFAULT_BASELINE_MODEL
    try:
        get_model(baseline)
    except ValueError as exc:
        raise ValueError(f"Unknown baseline_model_id '{baseline}'.") from exc

    with _CACHE_LOCK:
        cached = _CACHE.get(baseline)
        if cached is None:
            cached = _build_leaderboard(baseline)
            if not cached.unavailable_models:
                _CACHE[baseline] = cached
        return cached
