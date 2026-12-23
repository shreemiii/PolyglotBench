from langdetect import DetectorFactory, LangDetectException, detect
from langdetect.detector_factory import init_factory

DetectorFactory.seed = 0
# Load language profiles now. Loading them lazily is not thread-safe, so
# simultaneous first requests could be reported as "unknown".
init_factory()


def detect_language(text: str) -> str:
    candidate = text.strip()
    if len(candidate) < 3:
        return "unknown"

    try:
        return detect(candidate)
    except LangDetectException:
        return "unknown"
    except Exception:
        return "unknown"
