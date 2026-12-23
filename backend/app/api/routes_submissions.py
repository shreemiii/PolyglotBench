from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.common import (
    raise_server_error,
    run_analysis,
    validate_model_ids,
    validate_text,
)
from app.db.database import get_db
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse
from app.schemas.submissions import SubmissionResponse, SubmissionsResponse
from app.services.submission_service import list_recent_submissions, save_analysis_submission

router = APIRouter()


@router.post(
    "/submissions/from-analysis",
    response_model=SubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_submission_from_analysis(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
) -> SubmissionResponse:
    validate_text(payload.text)
    validate_model_ids(payload.model_ids)
    baseline_model_id, analyses = run_analysis(
        payload.text, payload.model_ids, payload.baseline_model_id
    )

    try:
        return save_analysis_submission(
            db=db,
            analyze_response=AnalyzeResponse(
                baseline_model_id=baseline_model_id,
                text_preview=payload.text[:120],
                analyses=analyses,
            ),
            selected_model_ids=payload.model_ids,
        )
    except SQLAlchemyError as exc:
        db.rollback()
        raise_server_error(exc)


@router.get("/submissions", response_model=SubmissionsResponse)
def get_submissions(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> SubmissionsResponse:
    try:
        return SubmissionsResponse(submissions=list_recent_submissions(db=db, limit=limit))
    except SQLAlchemyError as exc:
        raise_server_error(exc)
