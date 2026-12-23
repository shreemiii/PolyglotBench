from concurrent.futures import ThreadPoolExecutor

import pytest

from app.services import tokenizer_service
from app.services.tokenizer_service import count_tokens

ENGLISH = "Artificial intelligence is changing how people build software."
HINDI = "कृत्रिम बुद्धिमत्ता सॉफ्टवेयर बनाने के तरीके को बदल रही है।"
TAMIL = "செயற்கை நுண்ணறிவு மென்பொருள் உருவாக்கும் முறையை மாற்றுகிறது."


def test_count_tokens_returns_positive_integer_for_gpt4o_mini() -> None:
    token_count = count_tokens("Hello world", "gpt-4o-mini")
    assert isinstance(token_count, int)
    assert token_count > 0


# Expected values were produced with transformers.AutoTokenizer and tiktoken.
@pytest.mark.parametrize(
    ("model_id", "text", "expected"),
    [
        ("gpt-4o", ENGLISH, 9),
        ("gpt-4o", HINDI, 19),
        ("gpt-4o", TAMIL, 21),
        ("bert-base-multilingual-cased", ENGLISH, 10),
        ("bert-base-multilingual-cased", HINDI, 25),
        ("bert-base-multilingual-cased", TAMIL, 28),
        ("xlm-roberta-base", ENGLISH, 10),
        ("xlm-roberta-base", HINDI, 19),
        ("xlm-roberta-base", TAMIL, 16),
    ],
)
def test_counts_match_reference_tokenizers(model_id: str, text: str, expected: int) -> None:
    assert count_tokens(text, model_id) == expected


@pytest.mark.parametrize(
    "model_id",
    ["gpt-4o", "gpt-4o-mini", "bert-base-multilingual-cased", "xlm-roberta-base"],
)
def test_special_token_text_is_counted_not_rejected(model_id: str) -> None:
    assert count_tokens("before <|endoftext|> after", model_id) > 0


def test_simultaneous_first_requests_load_tokenizer_once(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    loads: list[str] = []

    def slow_loader(name: str):
        loads.append(name)
        return len

    monkeypatch.setattr(tokenizer_service, "_COUNTER_CACHE", {})
    monkeypatch.setitem(tokenizer_service._LOADERS, "tiktoken", slow_loader)
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda _: count_tokens("abc", "gpt-4o"), range(32)))
    assert len(loads) == 1
