from fastapi import APIRouter, HTTPException

from app.api.common import run_analysis, validate_model_ids, validate_text
from app.core.config import DEFAULT_BASELINE_MODEL, MAX_COMPARE_TEXTS
from app.schemas.compare import CompareRequest, CompareResponse, CompareTextResult

router = APIRouter()


@router.post("/compare", response_model=CompareResponse)
def compare_texts(payload: CompareRequest) -> CompareResponse:
    if not payload.texts:
        raise HTTPException(
            status_code=400, detail="texts must contain at least one text sample."
        )
    if len(payload.texts) > MAX_COMPARE_TEXTS:
        raise HTTPException(
            status_code=400,
            detail=f"texts must contain {MAX_COMPARE_TEXTS} samples or fewer.",
        )
    for index, text in enumerate(payload.texts):
        validate_text(text, field=f"texts[{index}]")
    validate_model_ids(payload.model_ids)

    results: list[CompareTextResult] = []
    for index, text in enumerate(payload.texts):
        baseline_model_id, analyses = run_analysis(
            text, payload.model_ids, payload.baseline_model_id
        )
        results.append(
            CompareTextResult(
                text_index=index,
                text_preview=text[:120],
                baseline_model_id=baseline_model_id,
                analyses=analyses,
            )
        )

    return CompareResponse(
        total_texts=len(payload.texts),
        model_ids=payload.model_ids,
        baseline_model_id=payload.baseline_model_id or DEFAULT_BASELINE_MODEL,
        results=results,
    )
