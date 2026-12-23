from fastapi import APIRouter

from app.api.common import run_analysis, validate_model_ids, validate_text
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse

router = APIRouter()


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_text(payload: AnalyzeRequest) -> AnalyzeResponse:
    validate_text(payload.text)
    validate_model_ids(payload.model_ids)
    baseline_model_id, analyses = run_analysis(
        payload.text, payload.model_ids, payload.baseline_model_id
    )

    return AnalyzeResponse(
        baseline_model_id=baseline_model_id,
        text_preview=payload.text[:120],
        analyses=analyses,
    )
