from __future__ import annotations

import http.client
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import app as desktop_app


class StaticCacheTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.dist_dir = Path(self.temp_dir.name)
        (self.dist_dir / "assets").mkdir()
        (self.dist_dir / "index.html").write_text(
            "<!doctype html><title>AShareKit</title>",
            encoding="utf-8",
        )
        (self.dist_dir / "assets" / "app.12345678.js").write_text(
            "console.log('ok')",
            encoding="utf-8",
        )

        self.original_dist_dir = desktop_app.DIST_DIR
        self.original_public_dir = desktop_app.PUBLIC_DIR
        self.original_app_dir = desktop_app.APP_DIR
        desktop_app.DIST_DIR = self.dist_dir
        desktop_app.PUBLIC_DIR = self.dist_dir / "missing-public"
        desktop_app.APP_DIR = self.dist_dir

        self.server = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            desktop_app._make_handler(None),
        )
        self.server.daemon_threads = True
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        desktop_app.DIST_DIR = self.original_dist_dir
        desktop_app.PUBLIC_DIR = self.original_public_dir
        desktop_app.APP_DIR = self.original_app_dir
        self.temp_dir.cleanup()

    def request_headers(self, path: str) -> dict[str, str]:
        connection = http.client.HTTPConnection(
            "127.0.0.1",
            self.server.server_port,
            timeout=5,
        )
        try:
            connection.request("GET", path)
            response = connection.getresponse()
            response.read()
            self.assertEqual(response.status, 200)
            return {key.lower(): value for key, value in response.getheaders()}
        finally:
            connection.close()

    def request(
        self,
        method: str,
        path: str,
        headers: dict[str, str] | None = None,
        body: bytes | None = None,
    ) -> tuple[int, dict[str, str]]:
        connection = http.client.HTTPConnection(
            "127.0.0.1",
            self.server.server_port,
            timeout=5,
        )
        try:
            connection.request(method, path, body=body, headers=headers or {})
            response = connection.getresponse()
            response.read()
            return response.status, {
                key.lower(): value for key, value in response.getheaders()
            }
        finally:
            connection.close()

    def test_html_is_never_cached(self) -> None:
        headers = self.request_headers("/index.html")

        self.assertIn("no-store", headers.get("cache-control", ""))
        self.assertEqual(headers.get("pragma"), "no-cache")

    def test_hashed_assets_are_immutable(self) -> None:
        headers = self.request_headers("/assets/app.12345678.js")

        cache_control = headers.get("cache-control", "")
        self.assertIn("immutable", cache_control)
        self.assertIn("max-age=31536000", cache_control)

    def test_cross_origin_api_request_is_rejected(self) -> None:
        status, headers = self.request(
            "POST",
            "/api/getSettings",
            headers={
                "Content-Type": "application/json",
                "Origin": "https://example.invalid",
            },
            body=b"{}",
        )

        self.assertEqual(status, 403)
        self.assertNotIn("access-control-allow-origin", headers)

    def test_loopback_preflight_is_allowed(self) -> None:
        origin = "http://127.0.0.1:5173"
        status, headers = self.request(
            "OPTIONS",
            "/api/getSettings",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
            },
        )

        self.assertEqual(status, 204)
        self.assertEqual(headers.get("access-control-allow-origin"), origin)
        self.assertIn("origin", headers.get("vary", "").lower())

    def test_non_loopback_host_header_is_rejected(self) -> None:
        status, _ = self.request(
            "POST",
            "/api/getSettings",
            headers={
                "Content-Type": "application/json",
                "Host": "example.invalid",
            },
            body=b"{}",
        )

        self.assertEqual(status, 403)


if __name__ == "__main__":
    unittest.main()
