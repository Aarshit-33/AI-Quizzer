import logging
from typing import Annotated, Literal

from flask import Flask, jsonify, request
from pydantic import BaseModel, Field, ValidationError, model_validator
from werkzeug.exceptions import HTTPException

import quiz_writer
from errors import UserError
from notes import MAX_CHARACTERS, pick_sections, read_pdf

logging.basicConfig(level=logging.INFO)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024


class QuizRequest(BaseModel):
    difficulty: Literal["EASY", "MEDIUM", "HARD"]
    count: int = Field(ge=3, le=10)
    # Topics the user already has. Using the same names again keeps their progress in one place.
    known_topics: list[Annotated[str, Field(max_length=60)]] = Field(default=[], max_length=20)


class TopicRequest(QuizRequest):
    # One letter is enough, because "C" is a topic too.
    topic: str = Field(min_length=1, max_length=200)
    # Questions the user got wrong before, for a progress test.
    mistakes: list[Annotated[str, Field(max_length=500)]] = Field(default=[], max_length=5)


class NotesRequest(QuizRequest):
    focus: str | None = Field(default=None, max_length=200)
    text: str | None = Field(default=None, max_length=MAX_CHARACTERS)
    pdf: str | None = None

    @model_validator(mode="after")
    def one_source(self):
        if bool(self.text) == bool(self.pdf):
            raise ValueError("Add your notes as text or as a PDF")
        return self


@app.get("/health")
def health():
    return {"status": "ok"}


# There is no login check here. Only the quiz service can reach this service, and it counts the daily limits.
@app.post("/from-topic")
def from_topic():
    body = TopicRequest.model_validate(request.get_json())
    return quiz_writer.from_topic(body.topic, body.mistakes, body.known_topics, body.difficulty, body.count)


@app.post("/from-notes")
def from_notes():
    body = NotesRequest.model_validate(request.get_json())
    sections = pick_sections(body.text or read_pdf(body.pdf), body.focus)
    return quiz_writer.from_notes(sections, body.focus, body.known_topics, body.difficulty, body.count)


@app.errorhandler(UserError)
def user_error(error):
    return jsonify(message=str(error)), error.status


@app.errorhandler(ValidationError)
def invalid(_error):
    return jsonify(message="Check your input"), 400


@app.errorhandler(HTTPException)
def http_error(error):
    return jsonify(message=error.name), error.code
