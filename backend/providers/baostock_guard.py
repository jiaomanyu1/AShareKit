from __future__ import annotations

import json
import os
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from providers.base import ProviderBlockedError

DAILY_REQUEST_LIMIT = 50_000
BLACKLIST_HOURS_PER_EVENT = 12
CHINA_TZ = timezone(timedelta(hours=8))


def _default_state_dir() -> Path:
    override = os.environ.get("ASHAREKIT_BAOSTOCK_STATE_DIR")
    if override:
        return Path(override)
    appdata = os.environ.get("APPDATA")
    if appdata:
        return Path(appdata) / "AShareKit"
    return Path.home() / ".asharekit"


def _parse_iso(value: Any) -> datetime | None:
    text = str(value or "").strip()
    if not text:
        return None
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _display_time(value: datetime) -> str:
    return value.astimezone(CHINA_TZ).strftime("%Y-%m-%d %H:%M:%S")


class _FileLock:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._handle = None
        self._locked = False

    def acquire(self, blocking: bool = False, timeout: float = 10.0) -> bool:
        if self._locked:
            return True

        self.path.parent.mkdir(parents=True, exist_ok=True)
        handle = self.path.open("a+b")
        handle.seek(0, os.SEEK_END)
        if handle.tell() == 0:
            handle.write(b"\0")
            handle.flush()
        handle.seek(0)

        deadline = time.monotonic() + max(0.0, timeout)
        while True:
            try:
                if os.name == "nt":
                    import msvcrt

                    msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl

                    fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                self._handle = handle
                self._locked = True
                return True
            except (OSError, IOError):
                if not blocking or time.monotonic() >= deadline:
                    handle.close()
                    return False
                time.sleep(0.05)

    def release(self) -> None:
        handle = self._handle
        if handle is None:
            return
        try:
            handle.seek(0)
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        except (OSError, IOError):
            pass
        finally:
            handle.close()
            self._handle = None
            self._locked = False

    def __enter__(self) -> "_FileLock":
        if not self.acquire(blocking=True):
            raise ProviderBlockedError(
                "Could not update the local BaoStock usage state because another "
                "process is holding its lock. Try again shortly."
            )
        return self

    def __exit__(self, _exc_type, _exc, _tb) -> None:
        self.release()


class BaoStockGuard:
    """Persist BaoStock's daily request, session, and blacklist rules per Windows user."""

    def __init__(self, state_dir: Path | None = None) -> None:
        base = Path(state_dir) if state_dir is not None else _default_state_dir()
        self.state_path = base / "baostock-usage.json"
        self.state_lock_path = base / "baostock-usage.lock"
        self.session_lock_path = base / "baostock-session.lock"
        self._session_lock = _FileLock(self.session_lock_path)

    @staticmethod
    def _empty_state() -> dict[str, Any]:
        return {
            "request_date": "",
            "request_count": 0,
            "blacklist_year": 0,
            "blacklist_count": 0,
            "cooldown_until": "",
            "last_blacklisted_at": "",
        }

    def _read_state(self) -> dict[str, Any]:
        state = self._empty_state()
        try:
            parsed = json.loads(self.state_path.read_text(encoding="utf-8"))
            if isinstance(parsed, dict):
                state.update(parsed)
        except (OSError, json.JSONDecodeError):
            pass
        try:
            state["request_count"] = max(0, int(state.get("request_count", 0) or 0))
        except (TypeError, ValueError):
            state["request_count"] = 0
        try:
            state["blacklist_year"] = max(0, int(state.get("blacklist_year", 0) or 0))
        except (TypeError, ValueError):
            state["blacklist_year"] = 0
        try:
            state["blacklist_count"] = max(0, int(state.get("blacklist_count", 0) or 0))
        except (TypeError, ValueError):
            state["blacklist_count"] = 0
        return state

    def _write_state(self, state: dict[str, Any]) -> None:
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.state_path.parent),
            prefix=f"{self.state_path.name}.",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                json.dump(state, handle, ensure_ascii=False, indent=2)
            os.replace(tmp_name, self.state_path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    def acquire_session(self) -> None:
        if self._session_lock.acquire(blocking=False):
            return
        raise ProviderBlockedError(
            "Another BaoStock connection is already active on this computer. "
            "BaoStock does not allow concurrent connections; wait for the active "
            "task to finish or use Sina Finance."
        )

    def release_session(self) -> None:
        self._session_lock.release()

    def reserve_requests(self, count: int, operation: str) -> None:
        requested = max(1, int(count))
        with _FileLock(self.state_lock_path):
            now = datetime.now(CHINA_TZ)
            today = now.date().isoformat()
            state = self._read_state()

            if state.get("request_date") != today:
                state["request_date"] = today
                state["request_count"] = 0

            cooldown = _parse_iso(state.get("cooldown_until"))
            if cooldown is not None and cooldown > datetime.now(timezone.utc):
                raise ProviderBlockedError(
                    "BaoStock blacklist cooldown is active until "
                    f"{_display_time(cooldown)} China time. The official rule is "
                    "12 hours multiplied by the number of blacklist incidents "
                    "in the current calendar year. Use Sina Finance or wait for release."
                )
            if cooldown is not None:
                state["cooldown_until"] = ""

            used = int(state.get("request_count", 0) or 0)
            if used + requested > DAILY_REQUEST_LIMIT:
                remaining = max(0, DAILY_REQUEST_LIMIT - used)
                raise ProviderBlockedError(
                    "Local BaoStock daily request guard stopped this call before the "
                    f"official 50,000 limit was exceeded ({used} used, {remaining} "
                    f"remaining, operation={operation}). Use Sina Finance or wait until tomorrow."
                )

            state["request_count"] = used + requested
            self._write_state(state)

    def record_blacklist(self) -> str:
        with _FileLock(self.state_lock_path):
            now = datetime.now(timezone.utc)
            local_now = now.astimezone(CHINA_TZ)
            state = self._read_state()
            year = local_now.year
            previous_year = int(state.get("blacklist_year", 0) or 0)
            previous_count = int(state.get("blacklist_count", 0) or 0)
            count = previous_count + 1 if previous_year == year else 1
            hours = count * BLACKLIST_HOURS_PER_EVENT
            cooldown_until = now + timedelta(hours=hours)

            state["blacklist_year"] = year
            state["blacklist_count"] = count
            state["cooldown_until"] = cooldown_until.isoformat()
            state["last_blacklisted_at"] = now.isoformat()
            self._write_state(state)

        return (
            f"Local cooldown recorded until {_display_time(cooldown_until)} China time "
            f"({hours}h = {count} blacklist incident(s) x 12h in {year})."
        )
