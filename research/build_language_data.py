"""Measure how many tokens the same document needs in every language.

The document is the Universal Declaration of Human Rights, from the `udhr` npm
package (https://github.com/wooorm/udhr), which packages the Unicode Consortium's
collection of translations. All thirty articles give the counts. The preamble is left
out because some translations do not include it. Article 1 is the text shown on the site.

Usage, from the repository root, with backend/requirements.txt and protobuf installed:

    npm install --prefix /tmp/udhr udhr
    python research/build_language_data.py /tmp/udhr/node_modules/udhr frontend/public/data
"""

import json
import re
import sys
import unicodedata
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

import sentencepiece
import tiktoken
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer

ARTICLES = 30
FULL_TEXT_STAGES = {4, 5}

# Where the collection holds several versions of a language, use the current one.
PREFERRED = {"cmn_hans", "cmn_hant", "deu_1996", "ron_2006", "ell_monotonic", "por_BR", "eng"}

# Everyday names for widely used languages. These are also the ones the site suggests.
COMMON = {
    "eng": "English", "spa": "Spanish", "cmn_hans": "Chinese (Simplified)", "cmn_hant": "Chinese (Traditional)", "hin": "Hindi",
    "arb": "Arabic", "ben": "Bengali", "por_BR": "Portuguese (Brazil)", "rus": "Russian", "jpn": "Japanese", "pan": "Punjabi",
    "deu_1996": "German", "fra": "French", "tur": "Turkish", "kor": "Korean", "vie": "Vietnamese", "tel": "Telugu", "mar": "Marathi",
    "tam": "Tamil", "urd": "Urdu", "ita": "Italian", "guj": "Gujarati", "pes_1": "Persian", "pol": "Polish", "ukr": "Ukrainian",
    "mal": "Malayalam", "kan": "Kannada", "mya": "Burmese", "swh": "Swahili", "ind": "Indonesian", "tha": "Thai", "amh": "Amharic",
    "khm": "Khmer", "lao": "Lao", "sin": "Sinhala", "nep": "Nepali", "heb": "Hebrew", "ell_monotonic": "Greek", "nld": "Dutch",
    "swe": "Swedish", "ron_2006": "Romanian", "hun": "Hungarian", "ces": "Czech", "fin": "Finnish", "kat": "Georgian", "hye": "Armenian",
    "yor": "Yoruba", "zul": "Zulu", "hau_3": "Hausa", "ibo": "Igbo", "som": "Somali", "tir": "Tigrinya", "tgl": "Tagalog",
    "bod": "Tibetan", "khk": "Mongolian", "kaz": "Kazakh", "san": "Sanskrit", "div": "Dhivehi", "cym": "Welsh", "nav": "Navajo",
}


class Declaration(HTMLParser):
    """Collect paragraphs and list items, and Article 1 on its own."""

    def __init__(self):
        super().__init__()
        self.article = None
        self.articles = set()
        self.keep = 0
        self.parts = []
        self.first = []

    def handle_starttag(self, tag, attrs):
        if tag == "article":
            self.article = int(dict(attrs).get("data-number") or 0)
            self.articles.add(self.article)
        elif tag in ("p", "li") and self.article:
            self.keep += 1

    def handle_endtag(self, tag):
        if tag == "article":
            self.article = None
        elif tag in ("p", "li") and self.keep:
            self.keep -= 1
            self.parts.append("\n")
            if self.article == 1:
                self.first.append(" ")

    def handle_data(self, data):
        if self.keep > 0:
            self.parts.append(data)
            if self.article == 1:
                self.first.append(data)


def tidy(text):
    lines = (re.sub(r"\s+", " ", line).strip() for line in text.split("\n"))
    return unicodedata.normalize("NFC", "\n".join(line for line in lines if line))


SCRIPTS = {"CJK": "Han", "HANGUL": "Hangul", "HIRAGANA": "Japanese", "KATAKANA": "Japanese", "CANADIAN": "Canadian syllabics",
           "OL": "Ol Chiki", "MEETEI": "Meetei Mayek", "TAI": "Tai", "NEW": "New Tai Lue", "NKO": "N'Ko", "MODIFIER": None, "FULLWIDTH": None}


def script_of(text):
    found = Counter()
    for char in text:
        if char.isalpha():
            word = unicodedata.name(char, "UNKNOWN").split()[0]
            script = SCRIPTS.get(word, word.capitalize())
            if script:
                found[script] += 1
    if found["Japanese"] > 0.05 * sum(found.values()):
        return "Japanese"
    return found.most_common(1)[0][0] if found else "Unknown"


def gpt(name):
    encoding = tiktoken.get_encoding(name)

    def measure(text):
        tokens = encoding.encode(text, disallowed_special=())
        return len(tokens), 0, [len(encoding.decode_single_token_bytes(t)) for t in tokens]

    return measure


def group(text, sizes):
    """Turn byte lengths into [characters, tokens] groups that end on a whole character."""
    ends = set()
    position = 0
    for char in text:
        position += len(char.encode())
        ends.add(position)
    characters = {end: i + 1 for i, end in enumerate(sorted(ends))}
    groups, tokens, done, position = [], 0, 0, 0
    for size in sizes:
        position += size
        tokens += 1
        if position in ends:
            groups.append([characters[position] - done, tokens])
            done, tokens = characters[position], 0
    return close(text, groups, done, tokens)


def close(text, groups, done, tokens=0):
    """Give characters or tokens left at the end to the last group."""
    groups[-1][0] += len(text) - done
    groups[-1][1] += tokens
    assert sum(g[0] for g in groups) == len(text)
    return groups


def spans_to_groups(text, spans):
    """Groups from character spans. Text between spans joins the following group."""
    groups, done = [], 0
    for start, end in spans:
        if end <= done and groups:
            groups[-1][1] += 1
            continue
        groups.append([end - done, 1])
        done = end
    return close(text, groups, done)


def main():
    package, out = Path(sys.argv[1]), Path(sys.argv[2])
    info = load_index(package / "index.js")
    o200k, cl100k = gpt("o200k_base"), gpt("cl100k_base")
    bert = Tokenizer.from_pretrained("bert-base-multilingual-cased")
    bert_unknown = bert.token_to_id("[UNK]")
    xlmr = sentencepiece.SentencePieceProcessor(model_file=hf_hub_download("xlm-roberta-base", "sentencepiece.bpe.model"))

    def measure(text):
        """Tokens and unreadable words for the four tokenizers."""
        a, b = o200k(text)[0], cl100k(text)[0]
        ids = bert.encode(text, add_special_tokens=False).ids
        pieces = xlmr.encode(text)
        return [a, b, len(ids), len(pieces)], [ids.count(bert_unknown) / len(ids), pieces.count(xlmr.unk_id()) / len(pieces)]

    def split(text):
        encoded = bert.encode(text, add_special_tokens=False)
        proto = xlmr.encode(text, return_type="proto")
        # SentencePiece reports positions in bytes, the Tokenizers library in characters.
        ends = [0] + [p.end for p in proto.pieces]
        sizes = [after - before for before, after in zip(ends, ends[1:])]
        return [group(text, o200k(text)[2]), group(text, cl100k(text)[2]), spans_to_groups(text, encoded.offsets), group(text, sizes)]

    rows, seen = [], set()
    # Later stages are better checked, so they win when a language appears twice.
    for item in sorted(info, key=lambda i: (i["code"] not in PREFERRED, -i["stage"], len(i["name"]), i["code"])):
        path = package / "declaration" / f"{item['code']}.html"
        if item["stage"] not in FULL_TEXT_STAGES or not path.exists() or item["name"].startswith("("):
            continue
        parser = Declaration()
        parser.feed(path.read_text())
        if not set(range(1, ARTICLES + 1)) <= parser.articles:
            continue
        text, first = tidy("".join(parser.parts)), tidy("".join(parser.first)).replace("\n", " ")
        if not first or len(text) < 1200:
            continue
        script = script_of(text)
        key = (item["iso6393"], script)
        if key in seen and item["code"] not in PREFERRED:
            continue
        seen.add(key)
        counts, unknown = measure(text)
        rows.append({"id": item["code"], "iso": item["iso6393"], "tag": item["bcp47"], "name": COMMON.get(item["code"], item["name"]), "common": item["code"] in COMMON, "script": script, "rtl": item["direction"] == "rtl", "words": len(text.split()), "chars": sum(not c.isspace() for c in text), "tokens": counts,
                     "unread": [round(u, 3) for u in unknown], "text": first, "split": split(first)})
    rows.sort(key=lambda r: r["name"])
    out.mkdir(parents=True, exist_ok=True)
    index = [{k: v for k, v in r.items() if k not in ("text", "split")} for r in rows]
    write(out / "languages.json", index)
    write(out / "article-one.json", {r["id"]: {"text": r["text"], "split": r["split"]} for r in rows})
    print(len({r["iso"] for r in rows}), "languages in", len(rows), "translations,", len({r["script"] for r in rows}), "scripts")


def load_index(path):
    """Read the package's list. It is a plain JavaScript array of objects."""
    source = path.read_text()
    body = source[source.index("export const udhr = [") + len("export const udhr = "):]
    body = body[: body.rindex("]") + 1]
    items = []
    for block in re.findall(r"\{(.*?)\n  \}", body, re.S):
        item = {}
        for name, single, double, number in re.findall(r"""(\w+):\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(-?[\d.]+))""", block):
            item[name] = float(number) if number else (single or double).replace("\\'", "'")
        items.append(item)
    return items


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
