"""Turns a user's notes into the few sections that are worth sending to the AI."""

import base64
import io
import logging
import os
from functools import cache

import faiss
from fastembed import TextEmbedding
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

from errors import UserError

# The free AI plan allows 8,000 tokens a minute, for the question and the answer together.
# 24 sections of 400 bytes are about 2,500 tokens, which leaves enough room for the answer.
# Small sections also mean that a result shows only the few sentences a question comes from.
SECTION_BYTES = 400
MAX_SECTIONS = 24

MAX_PAGES = 150
MAX_CHARACTERS = 200_000

log = logging.getLogger(__name__)

splitter = RecursiveCharacterTextSplitter(
    chunk_size=SECTION_BYTES,
    chunk_overlap=50,
    # Bytes and not characters, because Hindi for example needs more tokens per character than English.
    length_function=lambda text: len(text.encode()),
    separators=["\n\n", "\n", ". ", " ", ""],
    keep_separator="end",
)


@cache
def embedding_model() -> TextEmbedding:
    """Small enough to run here without a graphics card. Loaded on first use, because most quizzes don't need it."""
    return TextEmbedding("sentence-transformers/all-MiniLM-L6-v2", cache_dir=os.environ.get("MODEL_DIR"), threads=2)


def read_pdf(data: str) -> str:
    try:
        reader = PdfReader(io.BytesIO(base64.b64decode(data)))
        if reader.is_encrypted and not reader.decrypt(""):
            raise UserError("This PDF is protected with a password. Remove the password and try again.")
        if len(reader.pages) > MAX_PAGES:
            raise UserError(f"This PDF has too many pages. The limit is {MAX_PAGES}.")
        text = ""
        for page in reader.pages:
            text += (page.extract_text() or "") + "\n\n"
            if len(text) > MAX_CHARACTERS:
                break
    except UserError:
        raise
    except Exception as error:  # A broken PDF can fail in many ways inside pypdf.
        log.warning("Could not read a PDF: %r", error)
        raise UserError("This file could not be read. Is it a PDF?") from error
    if len(text.strip()) < 200:
        raise UserError("There is almost no text in this PDF. Scanned pages don't work, because they are pictures.")
    return text[:MAX_CHARACTERS]


def find_similar(sections: list[str], query: str, limit: int) -> list[int]:
    """The sections closest in meaning to the query, also when they use other words."""
    model = embedding_model()
    vectors = [*model.embed([*sections, query], batch_size=32)]
    index = faiss.IndexFlatIP(len(vectors[0]))
    for vector in vectors[:-1]:
        index.add(vector.reshape(1, -1))
    _, found = index.search(vectors[-1].reshape(1, -1), limit)
    return found[0].tolist()


def pick_sections(text: str, focus: str | None) -> list[str]:
    sections = [section.strip() for section in splitter.split_text(text) if section.strip()]
    if len(sections) <= MAX_SECTIONS:
        return sections
    if focus:
        chosen = find_similar(sections, focus, MAX_SECTIONS)
    else:
        # Nothing to search for, so take sections from the start to the end.
        chosen = [i * (len(sections) - 1) // (MAX_SECTIONS - 1) for i in range(MAX_SECTIONS)]
    # In the order of the notes, which reads better than the order of similarity.
    return [sections[i] for i in sorted(chosen)]
