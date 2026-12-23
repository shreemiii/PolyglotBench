from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def utc_now() -> datetime:
    """Current UTC time without tzinfo, matching the timezone-less column."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class AnalysisSubmission(Base):
    __tablename__ = "analysis_submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    text_preview: Mapped[str] = mapped_column(String(120), nullable=False)
    language_detected: Mapped[str] = mapped_column(String(32), nullable=False, default="unknown")
    selected_models: Mapped[str] = mapped_column(String(512), nullable=False)
    baseline_model_id: Mapped[str] = mapped_column(String(100), nullable=False)
    min_fairness_score: Mapped[float] = mapped_column(Float, nullable=False)
    max_token_multiplier: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False)
