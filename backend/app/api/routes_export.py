from typing import Any

from fastapi import APIRouter, HTTPException, Response

from app.api.common import run_analysis, validate_model_ids, validate_text
from app.core.config import PROJECT_NAME
from app.schemas.export import ExportRequest
from app.services.export_service import analyses_to_csv

router = APIRouter()


@router.post("/export", response_model=None)
def export_analysis(payload: ExportRequest) -> Any:
    validate_text(payload.text)
    validate_model_ids(payload.model_ids)
    if payload.format not in {"json", "csv"}:
        raise HTTPException(status_code=400, detail="format must be either 'json' or 'csv'.")

    baseline_model_id, analyses = run_analysis(
        payload.text, payload.model_ids, payload.baseline_model_id
    )

    if payload.format == "csv":
        return Response(
            content=analyses_to_csv(analyses),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="polyglotbench_export.csv"'},
        )

    return {
        "project": PROJECT_NAME,
        "export_format": "json",
        "baseline_model_id": baseline_model_id,
        "text_preview": payload.text[:120],
        "analyses": [analysis.model_dump() for analysis in analyses],
    }
