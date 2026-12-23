from pydantic import BaseModel


class LeaderboardRow(BaseModel):
    rank: int
    model_id: str
    display_name: str
    average_fairness_score: float


class LeaderboardResponse(BaseModel):
    languages: list[str]
    models: list[str]
    baseline_model_id: str
    leaderboard: list[LeaderboardRow]
    # Models left out of the ranking because their tokenizer failed.
    unavailable_models: list[str] = []
