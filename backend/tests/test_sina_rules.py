from __future__ import annotations

import unittest
from unittest.mock import Mock

import providers.sina_provider as sina_provider
from providers.base import ProviderBlockedError
from providers.sina_provider import SinaProvider


class SinaRulesTests(unittest.TestCase):
    def setUp(self) -> None:
        sina_provider._sina_last_request_at = 0.0

    def test_rate_limit_statuses_and_markers_are_detected(self) -> None:
        self.assertTrue(sina_provider._is_sina_block_response(403, ""))
        self.assertTrue(sina_provider._is_sina_block_response(429, ""))
        self.assertTrue(
            sina_provider._is_sina_block_response(200, "访问过于频繁，请稍后再试")
        )
        self.assertFalse(sina_provider._is_sina_block_response(500, "server error"))

    def test_rate_limit_response_stops_provider_immediately(self) -> None:
        provider = SinaProvider()
        session = Mock()
        response = Mock()
        response.status_code = 429
        response.text = "too many requests"
        session.get.return_value = response
        provider._session = session

        with self.assertRaises(ProviderBlockedError) as context:
            provider._get_json("https://example.invalid", {})

        self.assertIn("Sina Finance", str(context.exception))
        self.assertIn("BaoStock", str(context.exception))
        session.get.assert_called_once()


if __name__ == "__main__":
    unittest.main()
