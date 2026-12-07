from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import Mock

from providers.baostock_provider import BaoStockProvider
from providers.baostock_guard import BaoStockGuard
from providers.base import ProviderBlockedError


class BaoStockGuardTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.state_dir = Path(self.temp_dir.name)
        self.guard = BaoStockGuard(self.state_dir)

    def tearDown(self) -> None:
        self.guard.release_session()
        self.temp_dir.cleanup()

    def test_daily_request_limit_is_enforced(self) -> None:
        self.guard.reserve_requests(49_998, "test setup")
        self.guard.reserve_requests(2, "last allowed calls")

        with self.assertRaises(ProviderBlockedError):
            self.guard.reserve_requests(1, "over limit")

    def test_blacklist_cooldown_grows_by_12_hours(self) -> None:
        self.guard.record_blacklist()
        first = json.loads(self.guard.state_path.read_text(encoding="utf-8"))
        first_until = datetime.fromisoformat(first["cooldown_until"])

        self.guard.record_blacklist()
        second = json.loads(self.guard.state_path.read_text(encoding="utf-8"))
        second_until = datetime.fromisoformat(second["cooldown_until"])

        self.assertEqual(second["blacklist_count"], 2)
        self.assertGreaterEqual(
            (second_until - first_until).total_seconds(),
            11.99 * 3600,
        )
        self.assertGreater(second_until, datetime.now(timezone.utc))

        with self.assertRaises(ProviderBlockedError):
            self.guard.reserve_requests(1, "blocked by cooldown")

    def test_session_lock_blocks_another_process(self) -> None:
        backend_dir = Path(__file__).resolve().parents[1]
        env = os.environ.copy()
        env["ASHAREKIT_BAOSTOCK_STATE_DIR"] = str(self.state_dir)
        env["PYTHONPATH"] = str(backend_dir)
        holder_code = (
            "import sys\n"
            "from providers.baostock_guard import BaoStockGuard\n"
            "g = BaoStockGuard()\n"
            "g.acquire_session()\n"
            "print('locked', flush=True)\n"
            "sys.stdin.readline()\n"
            "g.release_session()\n"
        )
        contender_code = (
            "from providers.baostock_guard import BaoStockGuard\n"
            "from providers.base import ProviderBlockedError\n"
            "g = BaoStockGuard()\n"
            "try:\n"
            "    g.acquire_session()\n"
            "except ProviderBlockedError:\n"
            "    print('blocked')\n"
            "else:\n"
            "    g.release_session()\n"
            "    raise SystemExit('second session unexpectedly acquired the lock')\n"
        )

        holder = subprocess.Popen(
            [sys.executable, "-c", holder_code],
            cwd=backend_dir,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            assert holder.stdout is not None
            self.assertEqual(holder.stdout.readline().strip(), "locked")
            contender = subprocess.run(
                [sys.executable, "-c", contender_code],
                cwd=backend_dir,
                env=env,
                capture_output=True,
                text=True,
                timeout=10,
            )
            self.assertEqual(contender.returncode, 0, contender.stderr)
            self.assertEqual(contender.stdout.strip(), "blocked")
        finally:
            if holder.poll() is None and holder.stdin is not None:
                holder.stdin.write("release\n")
                holder.stdin.flush()
            holder.wait(timeout=10)
            if holder.stdin is not None:
                holder.stdin.close()
            if holder.stdout is not None:
                holder.stdout.close()
            if holder.stderr is not None:
                holder.stderr.close()

    def test_result_pages_are_counted_only_at_page_boundary(self) -> None:
        provider = BaoStockProvider()
        provider._guard = Mock()

        current_page = Mock()
        current_page.data = [["row"]] * 10_000
        current_page.cur_row_num = 0
        current_page.next.return_value = True
        self.assertTrue(provider._next_result(current_page, "test page"))
        provider._guard.reserve_requests.assert_not_called()

        next_page = Mock()
        next_page.data = [["row"]] * 10_000
        next_page.cur_row_num = 10_000
        next_page.next.return_value = True
        self.assertTrue(provider._next_result(next_page, "test page"))
        provider._guard.reserve_requests.assert_called_once_with(1, "test page")

        provider._guard.reset_mock()
        last_page = Mock()
        last_page.data = [["row"]] * 42
        last_page.cur_row_num = 42
        last_page.next.return_value = False
        self.assertFalse(provider._next_result(last_page, "test page"))
        provider._guard.reserve_requests.assert_not_called()


if __name__ == "__main__":
    unittest.main()
