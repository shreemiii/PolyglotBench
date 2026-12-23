"""Validation and error handling shared by the analysis routes."""

import logging
from typing import NoReturn

from fastapi import HTTPException

from app.core.config import DEFAULT_BASELINE_MODEL, MAX_TEXT_LENGTH
from app.schemas.analyze import ModelAnalysis
from app.services.analysis_service import analyze_text_against_models

logger = logging.getLogger(__name__)

GENERIC_ERROR = "The server could not complete this request. Please try again."


def raise_server_error(exc: Exception) -> NoReturn:
    """Log the real error and return a safe message to the client."""
    logger.error("Request failed", exc_info=exc)
    raise HTTPException(status_code=500, detail=GENERIC_ERROR) from exc


def validate_text(text: str, field: str = "Text") -> None:
    if not text or not text.strip():
        raise HTTPException(
            status_code=400, detail=f"{field} must not be empty or whitespace."
        )
    if len(text) > MAX_TEXT_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"{field} must be {MAX_TEXT_LENGTH:,} characters or fewer.",
        )


def validate_model_ids(model_ids: list[str]) -> None:
    if not model_ids:
        raise HTTPException(
            status_code=400, detail="model_ids must contain at least one model id."
        )
    if len(set(model_ids)) != len(model_ids):
        raise HTTPException(
            status_code=400, detail="model_ids must not contain duplicates."
        )


def run_analysis(
    text: str, model_ids: list[str], baseline_model_id: str | None
) -> tuple[str, list[ModelAnalysis]]:
    baseline = baseline_model_id or DEFAULT_BASELINE_MODEL
    try:
        return baseline, analyze_text_against_models(
            text=text, model_ids=model_ids, baseline_model_id=baseline
        )
    except ValueError as exc:
        message = str(exc)
        if message.startswith(("Unknown model_id", "Unknown baseline_model_id")):
            raise HTTPException(status_code=400, detail=message) from exc
        raise_server_error(exc)
    except Exception as exc:
        raise_server_error(exc)
