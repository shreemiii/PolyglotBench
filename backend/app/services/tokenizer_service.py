"""Tokenizer loading and token counting.

Only lightweight tokenizer libraries are used here. Loading the same tokenizers
through ``transformers`` peaks above 700 MB, which crashes small (512 MB) hosts.
XLM-R is loaded from its original SentencePiece file because the converted
``tokenizer.json`` alone needs several hundred megabytes to parse.
"""

from collections.abc import Callable
from threading import Lock

import sentencepiece
import tiktoken
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer

from app.core.model_registry import get_model, list_models

TokenCounter = Callable[[str], int]

_COUNTER_CACHE: dict[tuple[str, str], TokenCounter] = {}
# Requests run in a thread pool. Without the lock, simultaneous first requests
# would each load their own copy of a tokenizer and multiply peak memory.
_LOAD_LOCK = Lock()


def _load_tiktoken(tokenizer_name: str) -> TokenCounter:
    encoding = tiktoken.get_encoding(tokenizer_name)
    # disallowed_special=() treats strings such as "<|endoftext|>" as plain text
    # instead of raising an error.
    return lambda text: len(encoding.encode(text, disallowed_special=()))


def _load_huggingface(tokenizer_name: str) -> TokenCounter:
    tokenizer = Tokenizer.from_pretrained(tokenizer_name)
    return lambda text: len(tokenizer.encode(text, add_special_tokens=False).ids)


def _load_sentencepiece(tokenizer_name: str) -> TokenCounter:
    model_path = hf_hub_download(tokenizer_name, "sentencepiece.bpe.model")
    processor = sentencepiece.SentencePieceProcessor(model_file=model_path)
    return lambda text: len(processor.encode(text))


_LOADERS: dict[str, Callable[[str], TokenCounter]] = {
    "tiktoken": _load_tiktoken,
    "huggingface": _load_huggingface,
    "sentencepiece": _load_sentencepiece,
}


def _get_counter(model_id: str) -> TokenCounter:
    model_info = get_model(model_id)
    tokenizer_type = model_info["tokenizer_type"]
    tokenizer_name = model_info["tokenizer_name"]
    key = (tokenizer_type, tokenizer_name)

    counter = _COUNTER_CACHE.get(key)
    if counter is not None:
        return counter

    loader = _LOADERS.get(tokenizer_type)
    if loader is None:
        raise ValueError(
            f"Unsupported tokenizer_type '{tokenizer_type}' for model '{model_id}'."
        )

    with _LOAD_LOCK:
        counter = _COUNTER_CACHE.get(key)
        if counter is None:
            try:
                counter = loader(tokenizer_name)
            except Exception as exc:
                raise RuntimeError(
                    f"Failed to load tokenizer for model '{model_id}' "
                    f"(tokenizer_name='{tokenizer_name}')."
                ) from exc
            _COUNTER_CACHE[key] = counter
    return counter


def count_tokens(text: str, model_id: str) -> int:
    counter = _get_counter(model_id)
    try:
        return counter(text)
    except Exception as exc:
        raise RuntimeError(f"Failed to tokenize text for model '{model_id}'.") from exc


def preload_tokenizers() -> None:
    """Load every registered tokenizer. Run at image build time to cache the files."""
    for model in list_models():
        count_tokens("warm up", model["id"])


if __name__ == "__main__":
    preload_tokenizers()
    print("All tokenizers downloaded and ready.")
