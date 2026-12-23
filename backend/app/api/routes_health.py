import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db.database import SessionLocal

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "polyglotbench-backend",
    }


@router.get("/ready", response_model=None)
def ready() -> dict[str, str] | JSONResponse:
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Database readiness check failed")
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "database": "error",
            },
        )
    finally:
        db.close()

    return {
        "status": "ready",
        "database": "ok",
        "service": "polyglotbench-backend",
    }
