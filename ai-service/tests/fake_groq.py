"""Stands in for Groq, so the tests are free and also work without a key."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread


def good_quiz(count=3, **question):
    return {
        "can_make_quiz": True,
        "title": "Rivers",
        "questions": [
            {"text": f"Question {i}", "topic": "Rivers", "correct_answer": f"right {i}", "wrong_answers": ["x", "y", "z"], "hint": "think", "explanation": "because", **question}
            for i in range(count)
        ],
    }


class FakeGroq:
    def __init__(self):
        fake = self
        self.reset()

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                fake.requests.append(body)
                status, answer = fake.answers.get(body["model"], (200, good_quiz()))
                content = answer if isinstance(answer, str) else json.dumps(answer)
                reply = {"error": {"message": "failed"}} if status != 200 else {
                    "id": "1", "object": "chat.completion", "created": 1, "model": body["model"],
                    "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": content}}],
                }
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps(reply).encode())

            def log_message(self, *_args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}"

    def reset(self):
        self.requests, self.answers = [], {}
