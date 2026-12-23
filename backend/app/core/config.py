import os

from dotenv import load_dotenv

load_dotenv()

PROJECT_NAME = os.getenv("PROJECT_NAME", "PolyglotBench")
API_VERSION = os.getenv("API_VERSION", "0.1.0")
DEFAULT_BASELINE_MODEL = os.getenv("DEFAULT_BASELINE_MODEL", "gpt-4o-mini")


def normalize_database_url(url: str) -> str:
    # Hosts hand out "postgres://" or "postgresql://". SQLAlchemy rejects the first
    # and, from 2.1, uses psycopg 3 for the second. This project installs psycopg2.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg2://" + url[len(prefix):]
    return url


DATABASE_URL = normalize_database_url(
    os.getenv("DATABASE_URL", "sqlite:///./polyglotbench.db")
)
MAX_TEXT_LENGTH = int(os.getenv("MAX_TEXT_LENGTH", "20000"))
MAX_COMPARE_TEXTS = int(os.getenv("MAX_COMPARE_TEXTS", "50"))
CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")


def get_cors_origins() -> list[str]:
    return [origin.strip() for origin in CORS_ORIGINS.split(",") if origin.strip()]
