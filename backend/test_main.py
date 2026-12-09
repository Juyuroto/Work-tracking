import asyncio
import json
import os
import unittest
from unittest.mock import patch

from main import MAX_BODY, app


def post(path, body, headers=()):
    """Appelle l'app ASGI directement (pas de httpx) ; renvoie (statut, JSON)."""
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST",
        "path": path, "raw_path": path.encode(), "query_string": b"", "scheme": "http",
        "server": ("test", 80), "client": ("test", 1),
        "headers": [(b"content-type", b"application/json"), *headers],
    }
    sent = []

    async def receive():
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(message):
        sent.append(message)

    asyncio.run(app(scope, receive, send))
    status = next(m["status"] for m in sent if m["type"] == "http.response.start")
    return status, json.loads(b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body"))


@patch.dict(os.environ, {"DB_PATH": ":memory:"})
class TestMain(unittest.TestCase):
    def test_body_too_large(self):
        status, body = post("/companies", b"x", [(b"content-length", str(MAX_BODY + 1).encode())])
        self.assertEqual(status, 413)
        self.assertEqual(body, {"detail": "Requête trop volumineuse (64 Ko maximum)."})

    def test_invalid_body_does_not_echo_input(self):
        status, body = post("/companies", ["secret-input"])
        self.assertEqual(status, 400)
        self.assertEqual(body, {"detail": "Corps de requête invalide."})

    def test_valid_body_passes(self):
        status, body = post("/companies", {"name": "Acme Fictive"})
        self.assertEqual(status, 201)
        self.assertIn("id", body)


if __name__ == "__main__":
    unittest.main()
