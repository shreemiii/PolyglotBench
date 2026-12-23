from fastapi import APIRouter

from app.api.common import raise_server_error
from app.schemas.leaderboard import LeaderboardResponse
from app.services.leaderboard_service import generate_fairness_leaderboard

router = APIRouter()


@router.get("/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard() -> LeaderboardResponse:
    try:
        return generate_fairness_leaderboard()
    except Exception as exc:
        raise_server_error(exc)
