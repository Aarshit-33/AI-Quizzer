import base64
import io
import sys
from pathlib import Path

import pytest
from pypdf import PdfWriter

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent)]
import notes
from app import app
from fake_groq import FakeGroq, good_quiz
from quiz_writer import MODELS

groq = FakeGroq()
TOPIC = {"topic": "Rivers", "difficulty": "EASY", "count": 3}
NOTES = {"difficulty": "HARD", "count": 3}


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    groq.reset()
    monkeypatch.setenv("GROQ_API_KEY", "test")
    monkeypatch.setenv("GROQ_BASE_URL", groq.url)


def post(path, body):
    res = app.test_client().post(path, json=body)
    return res.status_code, res.get_json()


def make_pdf(*lines, pages=1, password=None):
    """A small real PDF, written by hand because pypdf can't add text."""
    stream = "BT /F1 12 Tf 14 TL 40 800 Td " + " ".join(f"({line}) Tj T*" for line in lines) + " ET"
    objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 850] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
               f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    data, places = "%PDF-1.4\n", []
    for i, content in enumerate(objects, 1):
        places.append(len(data))
        data += f"{i} 0 obj\n{content}\nendobj\n"
    table = "".join(f"{place:010} 00000 n \n" for place in places)
    data += f"xref\n0 6\n0000000000 65535 f \n{table}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n{len(data)}\n%%EOF"
    writer, out = PdfWriter(), io.BytesIO()
    for _ in range(pages):
        writer.append(io.BytesIO(data.encode()))
    if password:
        writer.encrypt(password, algorithm="RC4-128")
    writer.write(out)
    return base64.b64encode(out.getvalue()).decode()


def test_topic_quiz():
    status, quiz = post("/from-topic", TOPIC)
    assert status == 200 and len(quiz["questions"]) == 3
    for i, q in enumerate(quiz["questions"]):
        assert sorted(q["options"]) == sorted([f"right {i}", "x", "y", "z"])
        assert q["options"][q["correctIndex"]] == f"right {i}"


def test_correct_answer_is_not_always_in_the_same_place():
    groq.answers[MODELS[0]] = (200, good_quiz(10))
    places = [q["correctIndex"] for _ in range(5) for q in post("/from-topic", {**TOPIC, "count": 10})[1]["questions"]]
    assert set(places) == {0, 1, 2, 3}


def test_request_fits_the_free_plan_and_the_strict_format():
    text = "".join(f"Fact {i}: rivers carry water to the sea. " for i in range(4000))
    assert post("/from-notes", {**NOTES, "count": 10, "text": text, "known_topics": ["t" * 60] * 20})[0] in (200, 502)
    request = groq.requests[0]
    size = sum(len(m["content"].encode()) for m in request["messages"])
    # About 4 bytes are one token. Question and answer together must stay below 8,000 tokens.
    assert size / 4 + request["max_completion_tokens"] < 8000

    def check(schema):
        if schema.get("type") == "object":
            assert schema["additionalProperties"] is False and set(schema["required"]) == set(schema["properties"])
        for value in schema.values():
            for item in value.values() if isinstance(value, dict) else []:
                if isinstance(item, dict):
                    check(item)
    assert request["response_format"]["json_schema"]["strict"] is True
    check(request["response_format"]["json_schema"]["schema"])


@pytest.mark.parametrize("answer", [
    "not json", {"title": "x"}, good_quiz(2), good_quiz(3, wrong_answers=["x", "x", "y"]), good_quiz(3, wrong_answers=["x", "y"]),
    good_quiz(3, text="same question"), good_quiz(3, hint=" "), good_quiz(3, topic=" "),
])
def test_bad_answer_uses_the_second_model(answer):
    groq.answers[MODELS[0]] = (200, answer)
    assert post("/from-topic", TOPIC)[0] == 200
    assert [r["model"] for r in groq.requests] == MODELS
    groq.answers[MODELS[1]] = (200, answer)
    assert post("/from-topic", TOPIC)[0] == 502


def test_topics_and_old_mistakes_reach_the_ai():
    status, quiz = post("/from-topic", {**TOPIC, "topic": "C", "known_topics": ["SQL joins"], "mistakes": ["What is a pointer?"]})
    prompt = groq.requests[0]["messages"][1]["content"]
    assert status == 200 and "SQL joins" in prompt and "What is a pointer?" in prompt
    assert all(q["topic"] == "Rivers" for q in quiz["questions"])


def test_busy_and_broken_ai():
    groq.answers = {MODELS[0]: (429, "")}
    assert post("/from-topic", TOPIC)[0] == 200
    groq.answers = {model: (429, "") for model in MODELS}
    assert post("/from-topic", TOPIC) == (429, {"message": "The AI is busy right now. Please try again in a minute."})
    groq.answers = {model: (500, "") for model in MODELS}
    assert post("/from-topic", TOPIC)[0] == 502


def test_missing_key(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY")
    assert post("/from-topic", TOPIC)[0] == 503


def test_ai_refuses():
    no = (200, {"can_make_quiz": False, "title": "", "questions": []})
    groq.answers = {model: no for model in MODELS}
    assert post("/from-topic", TOPIC)[0] == 422
    groq.answers = {MODELS[0]: no}
    assert post("/from-topic", TOPIC)[0] == 200
    groq.answers = {MODELS[0]: (429, ""), MODELS[1]: no}
    assert post("/from-topic", TOPIC)[0] == 429


def test_input_is_checked_before_asking_the_ai():
    for path, body in [("/from-topic", {**TOPIC, "count": 50}), ("/from-topic", {**TOPIC, "difficulty": "x"}), ("/from-topic", []),
                       ("/from-notes", NOTES), ("/from-notes", {**NOTES, "text": "a", "pdf": "b"})]:
        assert post(path, body)[0] == 400
    assert not groq.requests


def test_notes_excerpt_comes_from_the_notes_and_wrong_numbers_are_dropped():
    text = "The Nile is a river in Africa. " * 20
    groq.answers[MODELS[0]] = (200, good_quiz(3, section=1))
    status, quiz = post("/from-notes", {**NOTES, "text": text})
    assert status == 200 and all(q["excerpt"] in text for q in quiz["questions"])
    for model in MODELS:
        groq.answers[model] = (200, good_quiz(3, section=99))
    assert post("/from-notes", {**NOTES, "text": text})[0] == 502


def test_reads_a_pdf():
    groq.answers[MODELS[0]] = (200, good_quiz(3, section=1))
    status, quiz = post("/from-notes", {**NOTES, "pdf": make_pdf(*[f"The Amazon carries much water, fact {i}." for i in range(20)])})
    assert status == 200 and "Amazon" in quiz["questions"][0]["excerpt"]


@pytest.mark.parametrize("pdf, message", [
    (base64.b64encode(b"hello").decode(), "Is it a PDF"),
    (make_pdf("short"), "almost no text"),
    (make_pdf("text " * 100, password="secret"), "password"),
    (make_pdf("text", pages=151), "too many pages"),
])
def test_unusable_pdfs_get_a_clear_message(pdf, message):
    status, body = post("/from-notes", {**NOTES, "pdf": pdf})
    assert status == 422 and message in body["message"]
    assert not groq.requests


SUBJECTS = {
    "cells": "Mitochondria turn sugar into energy for the cell. The nucleus stores the genetic code. Membranes control what enters.",
    "war": "The treaty of 1919 ended the fighting between the great powers. Soldiers returned home after four years in the trenches.",
    "money": "When a central bank raises interest rates, loans cost more and people spend less, which slows down rising prices.",
    "cooking": "Let the bread dough rest until it has doubled in size, then bake it in a very hot oven with some steam.",
}


@pytest.mark.parametrize("focus, subject", [("biology", "cells"), ("inflation", "money"), ("military history", "war"), ("baking recipes", "cooking")])
def test_focus_finds_the_right_part_even_with_other_words(focus, subject):
    assert focus.split()[0] not in SUBJECTS[subject].lower()
    sections = [f"{sentence} (part {i})" for i in range(5) for sentence in SUBJECTS.values()]
    best = [sections[i] for i in notes.find_similar(sections, focus, 5)]
    assert all(section.startswith(SUBJECTS[subject]) for section in best), best


def test_focus_is_used_for_long_notes():
    filler = "\n\n".join([SUBJECTS["war"], SUBJECTS["cooking"]] * 60)
    text = f"{filler}\n\n{SUBJECTS['cells']}\n\n{filler}"
    assert "Mitochondria" in "".join(notes.pick_sections(text, "how cells get energy"))
    assert "Mitochondria" not in "".join(notes.pick_sections(text, None))


def test_without_focus_the_whole_text_is_covered():
    text = "\n\n".join(f"Chapter {i}. " + "Some words here. " * 40 for i in range(60))
    sections = "".join(notes.pick_sections(text, None))
    assert "Chapter 0." in sections and "Some words" in notes.pick_sections(text, None)[-1]
    assert len(notes.pick_sections("Only a little text.", "anything")) == 1
