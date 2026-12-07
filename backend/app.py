#!/usr/bin/env python3
import argparse
import http.server
import json
import os
import re
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import uuid
import webbrowser
from datetime import datetime
from multiprocessing import freeze_support
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
IS_FROZEN = getattr(sys, "frozen", False)

if IS_FROZEN:
    sys.path.insert(0, str(ROOT))
    sys.path.insert(0, str(ROOT / "backend"))
    APP_DIR = Path(sys._MEIPASS)
    BUNDLE_DATA_DIR = APP_DIR / "backend" / "data"
    RUNTIME_ROOT = Path(sys.executable).resolve().parent
    DATA_DIR = RUNTIME_ROOT / "data"
else:
    APP_DIR = ROOT.parent
    BUNDLE_DATA_DIR = ROOT / "data"
    DATA_DIR = ROOT / "data"

TMP_DIR = DATA_DIR / "tmp"
LOG_DIR = DATA_DIR / "logs"
RESUME_PATH = DATA_DIR / "resume.json"
TASK_LIBRARY_PATH = DATA_DIR / "task-library.json"

TASK_FILE_SUFFIXES = (".status.json", ".control.json", ".codes.json", ".meta.json")

# Force PyInstaller to bundle data backend dependencies
try:
    import baostock  # noqa: F401
except ImportError:
    baostock = None

try:
    import requests  # noqa: F401
except ImportError:
    requests = None

DIST_DIR = APP_DIR / "dist"
PUBLIC_DIR = APP_DIR / "public"
SETTINGS_DIR = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming")) / "AShareKit"
SETTINGS_PATH = SETTINGS_DIR / "settings.json"

PORT = int(os.environ.get("ASHAREKIT_PORT", "8560"))
APP_WINDOW_WIDTH = 1600
APP_WINDOW_HEIGHT = 900
APP_WINDOW_TITLE = "AShareKit"
SINGLE_INSTANCE_MUTEX_NAME = "Local\\AShareKit.SingleInstance"
BROWSER_PROFILE_DIR = DATA_DIR / "browser-profile"
STEAM_GAME_URL = "https://store.steampowered.com/app/4828080/"
_single_instance_handle = None
_app_window_lock = threading.Lock()
_last_app_window_launch_at = 0.0

# ponytail: only matches the worker's "<code> failed <reason>" line format; extend when log formats change.
FAILED_CODE_RE = re.compile(
    r"(?<![\w.])((?:sh|sz|bj)[._]\d{6}|\d{6})(?![\d.])\s+(?:failed|失败)(?=\s|$|:)",
    re.IGNORECASE,
)
LOG_TASK_ID_RE = re.compile(r"\[Task start\].*?\btask_id=([^\s]+)", re.IGNORECASE)
LOG_STARTED_RE = re.compile(r"\[Task start\]\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})")
LOG_ENDED_RE = re.compile(r"^\[Task end\]\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})", re.MULTILINE)
LOG_TASK_FAILED_RE = re.compile(r"^\[Task failed\]", re.MULTILINE)
LOG_DONE_RE = re.compile(
    r"Task completed:\s*OK\s+(\d+),\s*(?:skipped|no data)\s+(\d+).*?\bfailed\s+(\d+)",
    re.IGNORECASE,
)
LOG_TOTAL_RE = re.compile(r"Actual stocks to download:\s*(\d+)", re.IGNORECASE)
LOG_SCOPE_RE = re.compile(r"^\s*Scope:\s*(.+)$", re.MULTILINE)
LOG_DATE_RANGE_RE = re.compile(r"^\s*Date range:\s*(.+)$", re.MULTILINE)
LOG_PROVIDER_RE = re.compile(r"^\s*Data source:\s*.*\(([^()]+)\)\s*$", re.MULTILINE)
LOG_BAR_TYPE_RE = re.compile(r"^\s*Bar type:\s*.*\(([^()]+)\)\s*$", re.MULTILINE)
LOG_OUT_DIR_RE = re.compile(r"^\s*Output directory:\s*(.+)$", re.MULTILINE)
LOG_OK_LINE_RE = re.compile(
    r"(?im)^\s*((?:sh|sz|bj)[._]\d{6}|\d{6})\s+(?:OK\s+\d+\s+rows|completed\s+\d+\s+rows)\b"
)
LOG_SKIP_LINE_RE = re.compile(
    r"(?im)^\s*((?:sh|sz|bj)[._]\d{6}|\d{6})\s+no data\b"
)
LOG_DATE_TEXT_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
LOG_LATEST_RANGE_RE = re.compile(r"Latest only\s*\((\d{4}-\d{2}-\d{2})\)", re.IGNORECASE)
LOG_RANGE_RE = re.compile(
    r"(\d{4}-\d{2}-\d{2})\s*(?:~|至|\bto\b)\s*(\d{4}-\d{2}-\d{2})",
    re.IGNORECASE,
)

SUPPORTED_LOCALES = {
    "en-US", "fr-FR", "it-IT", "de-DE", "es-ES", "da-DK", "uk-UA",
    "ru-RU", "bg-BG", "hu-HU", "id-ID", "tr-TR", "el-GR", "no-NO",
    "cs-CZ", "ja-JP", "pl-PL", "th-TH", "sv-SE", "zh-CN", "zh-TW",
    "ro-RO", "fi-FI", "nl-NL", "pt-BR", "pt-PT", "es-419", "vi-VN",
    "ar-SA", "ko-KR", "ms-MY",
}


def _write_json_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=f"{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp_name, str(path))
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _cleanup_stale_task_files(max_age_seconds: int = 24 * 3600) -> None:
    """Remove old task temp files, skipping any task whose status still says running."""
    if not TMP_DIR.is_dir():
        return
    cutoff = time.time() - max_age_seconds
    by_task: dict[str, dict[str, Path]] = {}
    for path in TMP_DIR.glob("*.json"):
        name = path.name
        if name.startswith("stocks-cache-"):
            continue
        suffix = next((s for s in TASK_FILE_SUFFIXES if name.endswith(s)), None)
        if suffix is None:
            continue
        by_task.setdefault(name[: -len(suffix)], {})[suffix] = path

    def is_old(path: Path) -> bool:
        try:
            return path.stat().st_mtime < cutoff
        except OSError:
            return False

    for files in by_task.values():
        status_path = files.get(".status.json")
        if status_path is not None:
            if not is_old(status_path):
                continue
            try:
                status = json.loads(status_path.read_text("utf-8"))
            except Exception:
                continue
            if status.get("running") or status.get("resumeAvailable"):
                continue
        elif not any(is_old(p) for p in files.values()):
            continue
        for path in files.values():
            if is_old(path):
                try:
                    path.unlink(missing_ok=True)
                except OSError:
                    pass


def _extract_failed_codes(text: str) -> list[str]:
    from task_worker import normalize_code

    codes: list[str] = []
    seen: set[str] = set()
    for match in FAILED_CODE_RE.finditer(text):
        code = normalize_code(match.group(1))
        if code and code not in seen:
            seen.add(code)
            codes.append(code)
    return codes


def _count_distinct_log_codes(pattern: re.Pattern, text: str) -> int:
    from task_worker import normalize_code

    codes: set[str] = set()
    for match in pattern.finditer(text):
        code = normalize_code(match.group(1))
        if code:
            codes.add(code)
    return len(codes)


def _parse_log_date_range(raw: str) -> tuple[str, str, bool]:
    text = str(raw or "").strip()
    latest = LOG_LATEST_RANGE_RE.search(text)
    if latest:
        value = latest.group(1)
        return value, value, True
    range_match = LOG_RANGE_RE.search(text)
    if range_match:
        return range_match.group(1), range_match.group(2), False
    single = LOG_DATE_TEXT_RE.search(text)
    if single:
        return single.group(0), single.group(0), False
    return "", "", False


def _parse_task_log_text(
    path: Path,
    text: str,
    modified_at: str,
    size_bytes: int | None = None,
) -> dict:
    text = text.lstrip("\ufeff")
    task_id_match = LOG_TASK_ID_RE.search(text)
    started_match = LOG_STARTED_RE.search(text)
    ended_match = LOG_ENDED_RE.search(text)
    done_match = LOG_DONE_RE.search(text)
    scope_match = LOG_SCOPE_RE.search(text)
    range_match = LOG_DATE_RANGE_RE.search(text)
    provider_match = LOG_PROVIDER_RE.search(text)
    bar_type_match = LOG_BAR_TYPE_RE.search(text)
    out_dir_match = LOG_OUT_DIR_RE.search(text)
    total_match = LOG_TOTAL_RE.search(text)
    failed_codes = _extract_failed_codes(text)

    if done_match:
        ok_count = int(done_match.group(1))
        skip_count = int(done_match.group(2))
        fail_count = int(done_match.group(3))
    else:
        ok_count = _count_distinct_log_codes(LOG_OK_LINE_RE, text)
        skip_count = _count_distinct_log_codes(LOG_SKIP_LINE_RE, text)
        fail_count = len(failed_codes)

    total = int(total_match.group(1)) if total_match else 0
    if not total:
        total = ok_count + skip_count + fail_count

    start_date, end_date, latest_only = _parse_log_date_range(
        range_match.group(1) if range_match else ""
    )
    started_at = started_match.group(1) if started_match else ""
    ended_at = ended_match.group(1) if ended_match else ""
    task_failed = bool(LOG_TASK_FAILED_RE.search(text))
    completed = bool(ended_match or done_match)
    if task_failed or (completed and total and fail_count >= total):
        status = "failed"
    elif completed and fail_count > 0:
        status = "partial"
    elif completed:
        status = "success"
    else:
        status = "incomplete"

    task_id = task_id_match.group(1) if task_id_match else path.stem
    scope = scope_match.group(1).strip() if scope_match else path.stem
    provider = provider_match.group(1).strip().lower() if provider_match else "baostock"
    bar_type = bar_type_match.group(1).strip() if bar_type_match else "daily"
    if size_bytes is None:
        try:
            size_bytes = path.stat().st_size
        except OSError:
            size_bytes = 0
    return {
        "id": path.stem,
        "fileName": path.name,
        "logPath": str(path.resolve()),
        "taskId": task_id,
        "startedAt": started_at,
        "endedAt": ended_at,
        "modifiedAt": modified_at,
        "date": (started_at or modified_at)[:10],
        "status": status,
        "completed": completed,
        "scope": scope,
        "dateRange": range_match.group(1).strip() if range_match else "",
        "startDate": start_date,
        "endDate": end_date,
        "latestOnly": latest_only,
        "provider": provider,
        "barType": bar_type,
        "outDir": out_dir_match.group(1).strip() if out_dir_match else "",
        "total": total,
        "ok": ok_count,
        "skip": skip_count,
        "fail": fail_count,
        "failedCodes": failed_codes,
        "retryable": bool(failed_codes),
        "sizeBytes": size_bytes,
    }


def _read_task_log_summary(path: Path) -> dict:
    stat = path.stat()
    text = path.read_text(encoding="utf-8", errors="replace")
    modified_at = datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
    return _parse_task_log_text(path, text, modified_at, stat.st_size)


def _safe_task_log_path(value) -> Path | None:
    raw = str(value or "").strip().replace("\\", "/")
    name = Path(raw).name
    if not name.startswith("download_") or not name.endswith(".log"):
        return None
    root = LOG_DIR.resolve()
    candidate = (LOG_DIR / name).resolve()
    if candidate.parent != root or not candidate.is_file():
        return None
    return candidate


def _run_task_worker_frozen(script_args):
    """Run task_worker via multiprocessing. script_args[0] is script path."""
    import sys as _sys
    _sys.path.insert(0, str(ROOT / "backend"))
    try:
        from task_worker import run as _tw_run
        _tw_run(script_args[1:])
    except SystemExit:
        pass
    except Exception as e:
        try:
            import json, traceback
            traceback.print_exc()
            tid = ""
            for i, a in enumerate(script_args):
                if a == "--task-id" and i + 1 < len(script_args):
                    tid = script_args[i + 1]
                    break
            if tid:
                sp = TMP_DIR / f"{tid}.status.json"
                _write_json_atomic(sp, {
                    "task_id": tid, "running": False, "paused": False,
                    "message": f"Task error: {e}",
                    "processed": 0, "total": 0, "ok": 0, "skip": 0, "fail": 0,
                    "percent": 0, "outDir": "", "noDataDetails": [],
                    "noDataCount": 0, "failReason": f"Task error: {e}",
                    "finished": False, "failed": True,
                })
        except Exception:
            pass


class JsApi:
    def __init__(self):
        self._current_task_id = ""
        self._current_proc = None
        self._start_lock = threading.Lock()
        self._proc_lock = threading.Lock()
        self._settings_cache = None
        self._catalog_cache: dict[str, dict] = {}
        self._catalog_lock = threading.Lock()
        self._task_library_lock = threading.Lock()

    def _settings(self):
        if self._settings_cache is not None:
            return self._settings_cache
        defaults = {"locale": "zh-CN", "autoOpenFolder": True, "customDataDir": ""}
        try:
            if SETTINGS_PATH.exists():
                raw = json.loads(SETTINGS_PATH.read_text("utf-8"))
                locale = raw.get("locale", "zh-CN")
                if locale not in SUPPORTED_LOCALES:
                    locale = "zh-CN"
                custom_data_dir = raw.get("customDataDir", "").strip()
                if not custom_data_dir and isinstance(raw.get("dataDir"), str) and os.path.isabs(raw["dataDir"]):
                    custom_data_dir = raw["dataDir"].strip()
                self._settings_cache = {
                    "locale": locale,
                    "autoOpenFolder": bool(raw.get("autoOpenFolder", True)),
                    "customDataDir": custom_data_dir,
                }
                return self._settings_cache
        except Exception:
            pass
        self._settings_cache = defaults
        return self._settings_cache

    def _save_settings(self, next_settings):
        self._settings_cache = next_settings
        _write_json_atomic(SETTINGS_PATH, next_settings)

    def _get_default_data_dir(self):
        return str(DATA_DIR / "downloads")

    def _resolve_data_dir(self):
        settings = self._settings()
        custom = settings.get("customDataDir", "").strip()
        if custom and os.path.isabs(custom):
            return os.path.normpath(custom)
        return self._get_default_data_dir()

    def _is_default_data_dir(self):
        return os.path.normpath(self._resolve_data_dir()) == os.path.normpath(self._get_default_data_dir())

    def _status_path(self, task_id):
        return TMP_DIR / f"{task_id}.status.json"

    def _control_path(self, task_id):
        return TMP_DIR / f"{task_id}.control.json"

    def _read_task_library(self):
        try:
            if TASK_LIBRARY_PATH.exists():
                data = json.loads(TASK_LIBRARY_PATH.read_text("utf-8"))
                if isinstance(data, dict) and isinstance(data.get("tasks"), dict):
                    return data
        except Exception:
            pass
        return {"version": 1, "tasks": {}}

    def _write_task_library(self, data):
        _write_json_atomic(TASK_LIBRARY_PATH, data)

    def _get_task_record(self, task_id):
        if not task_id:
            return {}
        with self._task_library_lock:
            record = self._read_task_library().get("tasks", {}).get(task_id)
            return dict(record) if isinstance(record, dict) else {}

    def _update_task_record(self, task_id, patch=None):
        if not task_id:
            return
        with self._task_library_lock:
            library = self._read_task_library()
            tasks = library.setdefault("tasks", {})
            current = tasks.get(task_id)
            record = dict(current) if isinstance(current, dict) else {}
            record.update(patch or {})
            record["taskId"] = task_id
            record["updatedAt"] = datetime.now().isoformat()
            tasks[task_id] = record
            self._write_task_library(library)

    def _task_support_files(self, task_id):
        if not task_id:
            return []
        return [
            TMP_DIR / f"{task_id}{suffix}"
            for suffix in (".status.json", ".control.json", ".codes.json", ".meta.json")
        ]

    def _load_task_json(self, task_id, suffix):
        if not task_id:
            return {}
        path = TMP_DIR / f"{task_id}{suffix}"
        try:
            data = json.loads(path.read_text("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def _stock_cache_path(self, provider):
        return TMP_DIR / f"stocks-cache-{provider}.json"

    def _bundled_stock_cache_path(self, provider):
        return BUNDLE_DATA_DIR / "bootstrap" / f"stocks-cache-{provider}.json"

    def _write_control(self, task_id, command):
        if not task_id:
            return
        _write_json_atomic(self._control_path(task_id), {"command": command})

    def _write_task_status(self, task_id, patch=None):
        if not task_id:
            return
        if patch is None:
            patch = {}
        status_path = self._status_path(task_id)
        status_path.parent.mkdir(parents=True, exist_ok=True)
        defaults = {
            "task_id": task_id,
            "running": True, "paused": False,
            "message": "Starting download task...",
            "processed": 0, "total": 0, "ok": 0, "skip": 0, "fail": 0,
            "percent": 0,
            "outDir": self._resolve_data_dir(),
            "noDataDetails": [],
            "noDataCount": 0,
            "failReason": "",
            "finished": False,
            "failed": False,
            "resumeAvailable": False,
        }
        current = {}
        if status_path.exists():
            try:
                current = json.loads(status_path.read_text("utf-8"))
            except Exception:
                pass
        merged = {**defaults, **current, **patch}
        _write_json_atomic(status_path, merged)

    def _read_resume_record(self):
        try:
            if not RESUME_PATH.exists():
                return None
            record = json.loads(RESUME_PATH.read_text("utf-8"))
            return record if isinstance(record, dict) else None
        except Exception:
            return None

    def _write_resume_record(self, task_id, status):
        if not task_id:
            return
        _write_json_atomic(RESUME_PATH, {
            "taskId": task_id,
            "processed": int(status.get("processed", 0) or 0),
            "total": int(status.get("total", 0) or 0),
            "outDir": str(status.get("outDir", "")),
            "updatedAt": datetime.now().isoformat(),
        })

    def _clear_resume_record(self, task_id=None, cleanup=False):
        record = self._read_resume_record()
        if not record:
            try:
                RESUME_PATH.unlink(missing_ok=True)
            except OSError:
                pass
            return
        record_task_id = str(record.get("taskId", ""))
        if task_id and record_task_id != task_id:
            return
        try:
            RESUME_PATH.unlink(missing_ok=True)
        except OSError:
            pass
        if cleanup and record_task_id:
            self._cleanup_task_support_files(record_task_id)

    def _get_resumable_task(self, task_id=None):
        record = self._read_resume_record()
        record_task_id = str((record or {}).get("taskId", ""))
        requested_task_id = str(task_id or "").strip()
        candidate_task_id = requested_task_id or record_task_id
        if not candidate_task_id:
            return None
        status_path = self._status_path(candidate_task_id)
        codes_path = TMP_DIR / f"{candidate_task_id}.codes.json"
        meta_path = TMP_DIR / f"{candidate_task_id}.meta.json"
        if not status_path.exists() or not codes_path.exists() or not meta_path.exists():
            if record_task_id == candidate_task_id:
                self._clear_resume_record(candidate_task_id)
            return None
        try:
            status = json.loads(status_path.read_text("utf-8"))
        except Exception:
            if record_task_id == candidate_task_id:
                self._clear_resume_record(candidate_task_id)
            return None
        if status.get("finished"):
            if record_task_id == candidate_task_id:
                self._clear_resume_record(candidate_task_id, cleanup=True)
            return None
        processed = int(status.get("processed", 0) or 0)
        total = int(status.get("total", 0) or 0)
        can_resume = bool(
            status.get("resumeAvailable")
            or status.get("running")
            or (total > 0 and processed < total)
        )
        if not can_resume:
            return None
        return {
            "taskId": candidate_task_id,
            "processed": processed,
            "total": total,
            "outDir": str(status.get("outDir") or (record or {}).get("outDir") or ""),
            "message": str(status.get("message", "")),
            "updatedAt": str((record or {}).get("updatedAt", "")),
        }

    def _cleanup_task_support_files(self, task_id, preserve_resume=False):
        """Delete codes/meta/control files once the task is no longer running."""
        if not task_id:
            return
        with self._proc_lock:
            if task_id == self._current_task_id and self._is_proc_alive(self._current_proc):
                return
        suffixes = (".control.json",) if preserve_resume else (
            ".control.json", ".codes.json", ".meta.json"
        )
        for suffix in suffixes:
            try:
                (TMP_DIR / f"{task_id}{suffix}").unlink(missing_ok=True)
            except OSError:
                pass

    def _sanitize_folder_part(self, text, max_len=36):
        cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", str(text or "Unnamed"))
        cleaned = re.sub(r"\s+", "", cleaned)
        cleaned = re.sub(r"\.+$", "", cleaned)
        return (cleaned or "Unnamed")[:max_len]

    def _resolve_provider_folder_part(self, payload):
        log_ctx = payload.get("logContext") or {}
        from_ui = log_ctx.get("providerLabel", "") if isinstance(log_ctx, dict) else ""
        provider_key = str(payload.get("provider", "sina")).lower()
        fallback = {"sina": "Sina", "baostock": "BaoStock"}
        raw = from_ui or fallback.get(provider_key, provider_key)
        raw = re.sub(r"[（(][^）)]*[）)]", "", raw).strip()
        return self._sanitize_folder_part(raw or "Unknown", 24)

    def _build_download_out_dir(self, base_dir, payload=None):
        if payload is None:
            payload = {}
        now = datetime.now()
        date_folder = f"{now.year}_{now.month:02d}_{now.day:02d}"
        time_part = f"{now.hour:02d}{now.minute:02d}{now.second:02d}"
        group = self._sanitize_folder_part(payload.get("groupName", ""))
        count = f"{int(payload.get('stockCount', 0))}stocks"
        provider_part = self._resolve_provider_folder_part(payload)
        bar_labels = {"daily": "Daily", "5m": "5min", "15m": "15min", "30m": "30min", "60m": "60min"}
        bar_label = bar_labels.get(payload.get("barType", "daily"), "Daily")
        folder_name = f"{time_part}_{group}_{count}_{provider_part}_{bar_label}"
        date_dir = Path(base_dir) / date_folder
        date_dir.mkdir(parents=True, exist_ok=True)
        full = date_dir / folder_name
        suffix = 1
        while full.exists():
            full = date_dir / f"{folder_name}_{suffix}"
            suffix += 1
        full.mkdir(parents=True, exist_ok=True)
        return str(full)

    def _is_proc_alive(self, proc):
        if proc is None:
            return False
        if hasattr(proc, "poll"):
            return proc.poll() is None
        return proc.is_alive()

    def _terminate_process_tree(self, proc):
        """Stop the worker and any child processes it started."""
        if proc is None:
            return
        if sys.platform == "win32" and getattr(proc, "pid", None):
            try:
                subprocess.run(
                    ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=subprocess.CREATE_NO_WINDOW,
                    timeout=10,
                )
            except Exception:
                pass
            try:
                proc.wait(timeout=5)
                return
            except Exception:
                pass
        if hasattr(proc, "terminate"):
            try:
                proc.terminate()
                proc.wait(timeout=5)
            except Exception:
                if hasattr(proc, "kill"):
                    try:
                        proc.kill()
                        proc.wait(timeout=5)
                    except Exception:
                        pass

    def _spawn_python(self, args):
        if IS_FROZEN:
            return subprocess.Popen(
                [sys.executable, "--task-worker"] + args[1:],
                cwd=str(RUNTIME_ROOT),
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0,
            )
        return subprocess.Popen(
            [sys.executable, "-X", "utf8"] + args,
            cwd=str(ROOT),
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0,
        )

    def _in_category(self, code, category):
        if category == "all":
            return True
        if category == "mainboard":
            return (code.startswith("sh.600") or code.startswith("sh.601") or
                    code.startswith("sh.603") or code.startswith("sh.605") or
                    code.startswith("sz.000") or code.startswith("sz.001"))
        if category == "chinext":
            return code.startswith("sz.300")
        if category == "star":
            return code.startswith("sh.688") or code.startswith("sh.689")
        return True

    def _load_stock_catalog(self, provider, force_refresh=False):
        provider = str(provider or "sina").lower()
        with self._catalog_lock:
            return self._load_stock_catalog_locked(provider, force_refresh)

    def _load_stock_catalog_locked(self, provider, force_refresh=False):
        if not force_refresh and provider in self._catalog_cache:
            return self._catalog_cache[provider]

        cache_path = self._stock_cache_path(provider)
        bundled_path = self._bundled_stock_cache_path(provider)
        TMP_DIR.mkdir(parents=True, exist_ok=True)

        # 1. Try runtime cache
        if not force_refresh and cache_path.exists():
            try:
                parsed = json.loads(cache_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list) and parsed["items"]:
                    result = {"ok": True, "items": parsed["items"], "cached": True}
                    self._catalog_cache[provider] = result
                    return result
            except Exception:
                pass

        # 2. Try bundled cache
        if not force_refresh and bundled_path.exists():
            try:
                parsed = json.loads(bundled_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list) and parsed["items"]:
                    _write_json_atomic(cache_path, parsed)
                    result = {"ok": True, "items": parsed["items"], "cached": True}
                    self._catalog_cache[provider] = result
                    return result
            except Exception:
                pass

        # 3. Fallback: try to import bundled stocks_query (might fail in frozen)
        try:
            result = self._load_stock_catalog_from_query(provider)
            if result.get("ok"):
                self._catalog_cache[provider] = result
            return result
        except Exception as e:
            return {"ok": False, "items": [], "message": f"Failed to load stock list: {e}"}

    def _load_stock_catalog_from_query(self, provider):
        script = str(ROOT / "stocks_query.py")
        if IS_FROZEN:
            import io, contextlib
            import stocks_query
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                try:
                    stocks_query.run(["--provider", provider, "--category", "all",
                                      "--query", "", "--page", "1", "--pageSize", "20000"])
                except SystemExit:
                    pass
            output = buf.getvalue()
        else:
            result = subprocess.run(
                [sys.executable, "-X", "utf8", script,
                 "--provider", provider, "--category", "all",
                 "--query", "", "--page", "1", "--pageSize", "20000"],
                cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", timeout=300,
                creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0,
            )
            output = result.stdout or result.stderr or ""
        lines = [l.strip() for l in output.split("\n") if l.strip()]
        parsed = None
        for line in reversed(lines):
            try:
                parsed = json.loads(line)
                break
            except json.JSONDecodeError:
                continue
        if parsed and parsed.get("ok") and isinstance(parsed.get("items"), list):
            cache_path = self._stock_cache_path(provider)
            _write_json_atomic(cache_path, {
                "updatedAt": int(time.time() * 1000),
                "items": parsed["items"],
            })
            result = {"ok": True, "items": parsed["items"]}
            self._catalog_cache[provider] = result
            return result
        msg = parsed.get("message", "Failed to load stock list") if parsed else "Unable to parse stocks_query.py output"
        return {"ok": False, "items": [], "message": msg}

    def getSettings(self, _payload=None):
        s = self._settings()
        data_dir_abs = self._resolve_data_dir()
        return {
            "ok": True,
            "dataDir": data_dir_abs,
            "defaultDataDir": self._get_default_data_dir(),
            "dataDirIsDefault": self._is_default_data_dir(),
            "locale": s.get("locale", "zh-CN"),
            "autoOpenFolder": s.get("autoOpenFolder", True),
        }

    def openAppWindow(self, _payload=None):
        threading.Thread(
            target=_activate_or_launch_app_window,
            name="asharekit-open-window",
            daemon=True,
        ).start()
        return {"ok": True}

    def openGamePage(self, _payload=None):
        try:
            if sys.platform == "win32":
                os.startfile(STEAM_GAME_URL)
            elif not webbrowser.open(STEAM_GAME_URL, new=2):
                return {"ok": False, "message": "Unable to open the Steam page"}
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "message": f"Unable to open the Steam page: {e}"}

    def saveSettings(self, payload=None):
        if payload is None:
            payload = {}
        current = dict(self._settings())
        if payload.get("locale") in SUPPORTED_LOCALES:
            current["locale"] = payload["locale"]
        if isinstance(payload.get("autoOpenFolder"), bool):
            current["autoOpenFolder"] = payload["autoOpenFolder"]
        if "dataDir" in payload:
            raw = str(payload.get("dataDir") or "").strip()
            if not raw:
                current["customDataDir"] = ""
            else:
                if not os.path.isabs(raw):
                    return {"ok": False, "message": "Data directory must be an absolute path"}
                resolved = os.path.normpath(os.path.abspath(raw))
                try:
                    Path(resolved).mkdir(parents=True, exist_ok=True)
                except Exception as e:
                    return {"ok": False, "message": f"Failed to create directory: {e}"}
                current["customDataDir"] = resolved
        self._save_settings(current)
        data_dir_abs = self._resolve_data_dir()
        return {
            "ok": True,
            "dataDir": data_dir_abs,
            "defaultDataDir": self._get_default_data_dir(),
            "dataDirIsDefault": self._is_default_data_dir(),
            "locale": current.get("locale", "zh-CN"),
            "autoOpenFolder": current.get("autoOpenFolder", True),
        }

    def listStocks(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "sina")).lower()
        category = str(payload.get("category", "all"))
        query = str(payload.get("query", "")).strip().lower()
        page = max(int(payload.get("page", 1)), 1)
        page_size = max(int(payload.get("pageSize", 20)), 1)
        force_refresh = bool(payload.get("forceRefresh", False))
        loaded = self._load_stock_catalog(provider, force_refresh)
        if not loaded.get("ok"):
            return {"ok": False, "total": 0, "items": [], "message": loaded.get("message", "Failed to load stock list")}
        rows = [s for s in loaded["items"] if self._in_category(str(s.get("code", "")), category)]
        if query:
            rows = [s for s in rows if query in str(s.get("code", "")).lower() or query in str(s.get("name", "")).lower()]
        total = len(rows)
        start = (page - 1) * page_size
        items = rows[start:start + page_size]
        return {"ok": True, "total": total, "items": items}

    def listCategoryCounts(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "sina")).lower()
        force_refresh = bool(payload.get("forceRefresh", False))
        loaded = self._load_stock_catalog(provider, force_refresh=force_refresh)
        if not loaded.get("ok"):
            return {"ok": False, "counts": {}, "message": loaded.get("message", "Failed to load stock list")}
        counts = {"all": len(loaded["items"]), "mainboard": 0, "chinext": 0, "star": 0}
        for s in loaded["items"]:
            code = str(s.get("code", ""))
            if code.startswith(("sh.600", "sh.601", "sh.603", "sh.605", "sz.000", "sz.001")):
                counts["mainboard"] += 1
            elif code.startswith("sz.300"):
                counts["chinext"] += 1
            elif code.startswith("sh.688") or code.startswith("sh.689"):
                counts["star"] += 1
        return {"ok": True, "counts": counts, "total": len(loaded["items"])}

    def refreshStocks(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "sina")).lower()
        try:
            loaded = self._load_stock_catalog(provider, force_refresh=True)
            if loaded.get("ok"):
                self._catalog_cache[provider] = loaded
                return {"ok": True, "total": len(loaded["items"]), "message": "Stock list refreshed"}
            refresh_error = loaded.get("message", "Online refresh failed")
        except Exception as exc:
            refresh_error = str(exc)
        loaded = self._load_stock_catalog(provider, force_refresh=False)
        if loaded.get("ok"):
            return {
                "ok": False,
                "total": len(loaded["items"]),
                "message": f"Online refresh failed; using local cache: {refresh_error}",
            }
        return {"ok": False, "total": 0, "message": f"Refresh failed: {refresh_error}"}

    def runDownload(self, payload=None):
        if payload is None:
            payload = {}
        with self._start_lock:
            with self._proc_lock:
                if self._is_proc_alive(self._current_proc):
                    return {"ok": False, "message": "A task is already running. Pause or stop it first.", "taskId": self._current_task_id}
            _cleanup_stale_task_files()
            script = str(ROOT / "task_worker.py")
            task_id = str(uuid.uuid4())
            args = [script, "--task-id", task_id]

            # 从内置缓存获取股票代码列表，worker 不再需要联网查股票列表
            provider_name = str(payload.get("provider", "sina")).strip().lower()
            category = str(payload.get("category", "all"))
            custom_codes = payload.get("customCodes")
            code_name_map: dict[str, str] = {}
            if category == "custom":
                if not isinstance(custom_codes, list) or not custom_codes:
                    return {"ok": False, "message": "Custom stock list is empty; cannot start download."}
                codes = [str(c).strip() for c in custom_codes if str(c).strip()]
                if not codes:
                    return {"ok": False, "message": "Custom stock list is empty; cannot start download."}
                raw_names = payload.get("codeNameMap")
                if isinstance(raw_names, dict):
                    for c in codes:
                        name = raw_names.get(str(c))
                        if name:
                            code_name_map[str(c)] = str(name)
                cached = self._catalog_cache.get(provider_name)
                if not cached:
                    try:
                        cache_path = self._stock_cache_path(provider_name)
                        if cache_path.exists():
                            parsed = json.loads(cache_path.read_text("utf-8").lstrip("\ufeff"))
                            if isinstance(parsed.get("items"), list):
                                cached = {"ok": True, "items": parsed["items"]}
                    except Exception:
                        cached = None
                if cached and cached.get("ok"):
                    code_set = set(codes)
                    suffix_to_code = {
                        code.rsplit(".", 1)[-1]: code
                        for code in codes
                    }
                    for row in cached["items"]:
                        row_code = str(row.get("code", ""))
                        matched = (
                            row_code
                            if row_code in code_set
                            else suffix_to_code.get(row_code.rsplit(".", 1)[-1])
                        )
                        if matched and matched not in code_name_map:
                            code_name_map[matched] = str(row.get("name") or matched)
            else:
                catalog = self._load_stock_catalog(provider_name, force_refresh=False)
                if catalog.get("ok"):
                    all_codes = [s["code"] for s in catalog["items"] if self._in_category(str(s.get("code", "")), category)]
                    code_name_map = {
                        str(s.get("code")): str(s.get("name") or s.get("code"))
                        for s in catalog["items"]
                        if self._in_category(str(s.get("code", "")), category)
                    }
                    try:
                        limit = max(int(payload.get("limit", 0) or 0), 0)
                    except (TypeError, ValueError):
                        limit = 0
                    codes = all_codes[:limit] if limit else all_codes
                else:
                    codes = []
            args += ["--provider", provider_name]
            codes_path = TMP_DIR / f"{task_id}.codes.json"
            if codes:
                _write_json_atomic(codes_path, codes)
                args += ["--codes-file", str(codes_path)]
                args += ["--category", "custom"]
            else:
                if category:
                    args += ["--category", category]
            if payload.get("latestOnly"):
                args.append("--latest")
            if payload.get("startDate"):
                args += ["--start", str(payload["startDate"])]
            if payload.get("endDate"):
                args += ["--end", str(payload["endDate"])]
            if payload.get("retry") is not None:
                args += ["--retry", str(payload["retry"])]
            if payload.get("delay") is not None:
                args += ["--delay", str(payload["delay"])]
            if payload.get("barType"):
                args += ["--bar-type", str(payload["barType"])]
            base_dir = self._resolve_data_dir()
            Path(base_dir).mkdir(parents=True, exist_ok=True)
            download_out_dir = self._build_download_out_dir(base_dir, payload)
            args += ["--out-dir", download_out_dir]
            TMP_DIR.mkdir(parents=True, exist_ok=True)
            ui_meta_path = TMP_DIR / f"{task_id}.meta.json"
            ui_meta = {**payload, "taskId": task_id, "outDir": download_out_dir,
                        "outDirAbs": download_out_dir, "startedAt": datetime.now().isoformat(),
                        "codeNameMap": code_name_map}
            _write_json_atomic(ui_meta_path, ui_meta)
            default_task_name = str(
                payload.get("taskName")
                or (payload.get("logContext") or {}).get("categoryLabel")
                or payload.get("groupName")
                or "Download"
            ).strip()
            self._update_task_record(task_id, {
                "name": default_task_name,
                "createdAt": datetime.now().isoformat(),
                "deleted": False,
            })
            args += ["--ui-meta", str(ui_meta_path)]
            # 传递相同的 tmp 目录，确保子进程读写同一份状态文件
            args += ["--tmp-dir", str(TMP_DIR)]
            args += ["--log-dir", str(LOG_DIR)]
            self._write_task_status(task_id, {"running": True, "message": "Starting background download process...", "outDir": download_out_dir})
            try:
                proc = self._spawn_python(args)
            except Exception as e:
                for cleanup_path in (
                    self._status_path(task_id),
                    ui_meta_path,
                    codes_path,
                ):
                    try:
                        cleanup_path.unlink(missing_ok=True)
                    except OSError:
                        pass
                return {"ok": False, "message": f"Failed to start download process: {e}"}
            self._clear_resume_record()
            with self._proc_lock:
                self._current_task_id = task_id
                self._current_proc = proc
            return {"ok": True, "message": "Task started", "taskId": task_id, "outDir": download_out_dir}

    def getResumableTask(self, _payload=None):
        with self._proc_lock:
            if self._is_proc_alive(self._current_proc):
                return {"ok": True, "taskId": ""}
        task = self._get_resumable_task()
        if not task:
            return {"ok": True, "taskId": ""}
        return {"ok": True, **task}

    def resumeDownload(self, payload=None):
        task_id = (
            str(payload.get("taskId", "") or "").strip()
            if isinstance(payload, dict)
            else str(payload or "").strip()
        )
        with self._start_lock:
            with self._proc_lock:
                if self._is_proc_alive(self._current_proc):
                    return {
                        "ok": False,
                        "message": "A task is already running. Pause or stop it first.",
                        "taskId": self._current_task_id,
                    }
            task = self._get_resumable_task(task_id)
            if not task:
                return {"ok": False, "message": "The saved download task is no longer available."}
            task_id = task["taskId"]
            meta_path = TMP_DIR / f"{task_id}.meta.json"
            codes_path = TMP_DIR / f"{task_id}.codes.json"
            try:
                meta = json.loads(meta_path.read_text("utf-8"))
            except Exception as exc:
                return {"ok": False, "message": f"Failed to read saved task: {exc}"}
            out_dir = str(meta.get("outDir") or task.get("outDir") or "")
            provider_name = str(meta.get("provider", "sina")).strip().lower()
            args = [
                str(ROOT / "task_worker.py"),
                "--task-id", task_id,
                "--provider", provider_name,
                "--codes-file", str(codes_path),
                "--category", "custom",
                "--resume",
            ]
            if meta.get("latestOnly"):
                args.append("--latest")
            if meta.get("startDate"):
                args += ["--start", str(meta["startDate"])]
            if meta.get("endDate"):
                args += ["--end", str(meta["endDate"])]
            if meta.get("retry") is not None:
                args += ["--retry", str(meta["retry"])]
            if meta.get("delay") is not None:
                args += ["--delay", str(meta["delay"])]
            if meta.get("barType"):
                args += ["--bar-type", str(meta["barType"])]
            args += ["--out-dir", out_dir]
            args += ["--ui-meta", str(meta_path)]
            args += ["--tmp-dir", str(TMP_DIR)]
            args += ["--log-dir", str(LOG_DIR)]
            try:
                self._control_path(task_id).unlink(missing_ok=True)
            except OSError:
                pass
            self._write_task_status(task_id, {
                "running": True,
                "paused": False,
                "finished": False,
                "failed": False,
                "resumeAvailable": False,
                "message": f"Resuming task from {task['processed']}/{task['total']}...",
                "outDir": out_dir,
            })
            try:
                proc = self._spawn_python(args)
            except Exception as exc:
                self._write_task_status(task_id, {
                    "running": False,
                    "resumeAvailable": True,
                    "message": "Task stopped; resume is available.",
                })
                try:
                    status = json.loads(self._status_path(task_id).read_text("utf-8"))
                    self._write_resume_record(task_id, status)
                except Exception:
                    pass
                return {"ok": False, "message": f"Failed to resume download process: {exc}"}
            with self._proc_lock:
                self._current_task_id = task_id
                self._current_proc = proc
            return {"ok": True, "message": "Task resumed", "taskId": task_id, "outDir": out_dir}

    def getStatus(self, task_id=None):
        tid = str(task_id or self._current_task_id or "")
        if not tid:
            return None
        status_path = self._status_path(tid)
        if not status_path.exists():
            return None
        try:
            status = json.loads(status_path.read_text("utf-8"))
            with self._proc_lock:
                if status.get("running") and tid == self._current_task_id:
                    proc = self._current_proc
                    if proc is not None and not self._is_proc_alive(proc):
                        status["running"] = False
                        status["finished"] = False
                        status["failed"] = True
                        status["resumeAvailable"] = (
                            (TMP_DIR / f"{tid}.codes.json").exists()
                            and (TMP_DIR / f"{tid}.meta.json").exists()
                        )
                        if not status.get("message") or any(
                            word in status.get("message", "")
                            for word in ("Starting", "Loading", "Connecting")
                        ):
                            status["message"] = "Task ended (worker exited)"
                        try:
                            _write_json_atomic(status_path, status)
                        except Exception:
                            pass
            if not status.get("running"):
                if status.get("resumeAvailable"):
                    self._write_resume_record(tid, status)
                else:
                    self._clear_resume_record(tid)
                    self._cleanup_task_support_files(tid)
            return status
        except Exception:
            return None

    def pauseTask(self, task_id=None):
        self._write_control(str(task_id or self._current_task_id), "pause")
        return {"ok": True}

    def resumeTask(self, task_id=None):
        self._write_control(str(task_id or self._current_task_id), "run")
        return {"ok": True}

    def stopTask(self, task_id=None):
        tid = str(task_id or self._current_task_id)
        self._write_control(tid, "stop")
        with self._proc_lock:
            if tid and tid == self._current_task_id:
                self._terminate_process_tree(self._current_proc)
        if tid:
            resume_available = (
                (TMP_DIR / f"{tid}.codes.json").exists()
                and (TMP_DIR / f"{tid}.meta.json").exists()
            )
            self._cleanup_task_support_files(tid, preserve_resume=resume_available)
            self._write_task_status(tid, {
                "running": False,
                "paused": False,
                "finished": False,
                "failed": False,
                "resumeAvailable": resume_available,
                "message": "Task stopped",
            })
            if resume_available:
                try:
                    status = json.loads(self._status_path(tid).read_text("utf-8"))
                    self._write_resume_record(tid, status)
                except Exception:
                    pass
            else:
                self._clear_resume_record(tid)
            return {"ok": True, "resumable": resume_available}
        return {"ok": True, "resumable": False}

    @staticmethod
    def _focus_explorer_window(folder_path):
        """Bring the Explorer window for a folder to the foreground on Windows."""
        if sys.platform != "win32":
            return

        import ctypes
        from ctypes import wintypes

        folder_name = Path(folder_path).name
        if not folder_name:
            return

        user32 = ctypes.WinDLL("user32", use_last_error=True)
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        user32.GetForegroundWindow.restype = wintypes.HWND
        user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
        user32.GetWindowThreadProcessId.restype = wintypes.DWORD
        user32.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
        user32.AttachThreadInput.restype = wintypes.BOOL
        user32.SetForegroundWindow.argtypes = [wintypes.HWND]
        user32.SetForegroundWindow.restype = wintypes.BOOL
        kernel32.GetCurrentThreadId.restype = wintypes.DWORD

        def find_windows():
            matches = []

            @enum_proc_type
            def enum_proc(hwnd, _lparam):
                if not user32.IsWindowVisible(hwnd):
                    return True
                class_name = ctypes.create_unicode_buffer(64)
                if not user32.GetClassNameW(hwnd, class_name, len(class_name)):
                    return True
                if class_name.value != "CabinetWClass":
                    return True
                title = ctypes.create_unicode_buffer(512)
                if not user32.GetWindowTextW(hwnd, title, len(title)):
                    return True
                if title.value.startswith(folder_name):
                    matches.append(int(hwnd))
                return True

            user32.EnumWindows(enum_proc, 0)
            return matches

        for _ in range(20):
            windows = find_windows()
            if windows:
                hwnd = windows[-1]
                user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                foreground_thread = user32.GetWindowThreadProcessId(
                    user32.GetForegroundWindow(), None
                )
                current_thread = kernel32.GetCurrentThreadId()
                attached = False
                if foreground_thread and foreground_thread != current_thread:
                    attached = user32.AttachThreadInput(current_thread, foreground_thread, True)
                try:
                    if not user32.SetForegroundWindow(hwnd) and hasattr(user32, "SwitchToThisWindow"):
                        user32.SwitchToThisWindow(hwnd, True)
                finally:
                    if attached:
                        user32.AttachThreadInput(current_thread, foreground_thread, False)
                return
            time.sleep(0.05)

    def openDataDir(self, _payload=None):
        target = self._resolve_data_dir()
        Path(target).mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(target)
            self._focus_explorer_window(target)
        return {"ok": True}

    def openFolder(self, folder_path=None):
        if not folder_path:
            return {"ok": False, "message": "Path is empty"}
        raw = str(folder_path).strip()
        if os.path.isabs(raw):
            target = os.path.normpath(raw)
        else:
            target = os.path.normpath(os.path.join(str(DATA_DIR), raw.replace("/", "\\")))
        Path(target).mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(target)
            self._focus_explorer_window(target)
        return {"ok": True}

    def pickDataDir(self, _payload=None):
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            folder = filedialog.askdirectory(title="Choose data download folder")
            root.destroy()
            if folder:
                return {"ok": True, "path": os.path.normpath(folder)}
        except Exception:
            pass
        return {"ok": False, "canceled": True}

    def exportLog(self, _payload=None):
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        logs = [p for p in LOG_DIR.glob("download_*.log") if p.is_file()]
        if logs:
            return str(max(logs, key=lambda p: (p.stat().st_mtime_ns, p.name)))
        src = LOG_DIR / "runtime.log"
        if not src.exists():
            src.write_text("AShareKit runtime log\n", "utf-8")
        return str(src)

    def _task_logs_by_id(self):
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        grouped: dict[str, list[dict]] = {}
        for path in LOG_DIR.glob("download_*.log"):
            if not path.is_file():
                continue
            try:
                summary = _read_task_log_summary(path)
            except Exception:
                continue
            task_id = str(summary.get("taskId") or summary.get("id") or "").strip()
            if not task_id:
                continue
            grouped.setdefault(task_id, []).append(summary)
        return grouped

    def listTasks(self, payload=None):
        try:
            limit = max(1, min(int((payload or {}).get("limit", 300)), 1000))
        except (TypeError, ValueError):
            limit = 300
        grouped = self._task_logs_by_id()
        library_tasks = self._read_task_library().get("tasks", {})
        with self._proc_lock:
            active_task_id = (
                self._current_task_id
                if self._is_proc_alive(self._current_proc)
                else ""
            )

        items: list[dict] = []
        for task_id, summaries in grouped.items():
            record = library_tasks.get(task_id)
            record = record if isinstance(record, dict) else {}
            if record.get("deleted"):
                continue

            summaries.sort(
                key=lambda item: (
                    str(item.get("startedAt") or item.get("modifiedAt") or ""),
                    str(item.get("fileName") or ""),
                )
            )
            first = summaries[0]
            latest = summaries[-1]
            status_data = self._load_task_json(task_id, ".status.json")
            meta = self._load_task_json(task_id, ".meta.json")
            codes_path = TMP_DIR / f"{task_id}.codes.json"
            support_ready = (
                codes_path.exists()
                and (TMP_DIR / f"{task_id}.meta.json").exists()
                and (TMP_DIR / f"{task_id}.status.json").exists()
            )

            failed_codes: list[str] = []
            seen_failed: set[str] = set()
            for summary in summaries:
                for code in summary.get("failedCodes") or []:
                    text = str(code)
                    if text and text not in seen_failed:
                        seen_failed.add(text)
                        failed_codes.append(text)

            status_total = int(status_data.get("total", 0) or 0)
            use_status = bool(status_total > 0 or status_data.get("finished"))
            count_source = status_data if use_status else latest
            total = int(count_source.get("total", 0) or 0)
            ok_count = int(count_source.get("ok", 0) or 0)
            skip_count = int(count_source.get("skip", 0) or 0)
            fail_count = int(count_source.get("fail", 0) or 0)
            processed = int(
                status_data.get(
                    "processed",
                    ok_count + skip_count + fail_count,
                )
                or 0
            )
            completed = bool(
                status_data.get("finished")
                or any(bool(summary.get("completed")) for summary in summaries)
            )
            is_active = bool(active_task_id and task_id == active_task_id)
            can_resume = bool(support_ready and not completed and not is_active)
            can_retry = bool(failed_codes and not is_active)

            if is_active:
                task_status = "paused" if status_data.get("paused") else "running"
            elif completed:
                if fail_count >= total and total > 0:
                    task_status = "failed"
                elif fail_count > 0 or status_data.get("failed"):
                    task_status = "partial"
                else:
                    task_status = "success"
            elif status_data.get("failed"):
                task_status = "failed"
            elif support_ready:
                task_status = "stopped"
            else:
                task_status = str(latest.get("status") or "incomplete")

            log_ctx = meta.get("logContext") if isinstance(meta.get("logContext"), dict) else {}
            default_name = str(
                record.get("name")
                or log_ctx.get("categoryLabel")
                or meta.get("groupName")
                or latest.get("scope")
                or task_id[:8]
            ).strip()
            start_date = str(
                meta.get("startDate")
                or latest.get("startDate")
                or ""
            )
            end_date = str(
                meta.get("endDate")
                or latest.get("endDate")
                or start_date
            )
            started_at = str(
                record.get("createdAt")
                or meta.get("startedAt")
                or first.get("startedAt")
                or first.get("modifiedAt")
                or ""
            )
            date_range = str(latest.get("dateRange") or "")
            if not date_range and start_date:
                date_range = start_date if end_date == start_date else f"{start_date} ~ {end_date}"

            items.append({
                "taskId": task_id,
                "name": default_name,
                "status": task_status,
                "completed": completed,
                "running": is_active and task_status == "running",
                "paused": is_active and task_status == "paused",
                "canResume": can_resume,
                "canRetry": can_retry,
                "processed": processed,
                "total": total,
                "ok": ok_count,
                "skip": skip_count,
                "fail": fail_count,
                "failedCodes": failed_codes,
                "startedAt": started_at,
                "updatedAt": str(latest.get("modifiedAt") or ""),
                "date": (started_at or str(latest.get("date") or ""))[:10],
                "dateRange": date_range,
                "startDate": start_date,
                "endDate": end_date,
                "provider": str(latest.get("provider") or meta.get("provider") or "sina"),
                "barType": str(latest.get("barType") or meta.get("barType") or "daily"),
                "outDir": str(
                    status_data.get("outDir")
                    or meta.get("outDirAbs")
                    or meta.get("outDir")
                    or latest.get("outDir")
                    or ""
                ),
                "fileName": str(latest.get("fileName") or ""),
                "logFiles": [str(summary.get("fileName") or "") for summary in summaries],
            })

        items.sort(
            key=lambda item: (
                str(item.get("startedAt") or item.get("date") or ""),
                str(item.get("taskId") or ""),
            ),
            reverse=True,
        )
        return {
            "ok": True,
            "items": items[:limit],
            "total": len(items),
            "logDir": str(LOG_DIR),
        }

    def renameTask(self, payload=None):
        payload = payload or {}
        task_id = str(payload.get("taskId") or "").strip()
        name = str(payload.get("name") or "").strip()
        if not task_id:
            return {"ok": False, "message": "Task id is required."}
        if not name:
            return {"ok": False, "message": "Task name cannot be empty."}
        if len(name) > 80:
            return {"ok": False, "message": "Task name is too long."}
        current = self._get_task_record(task_id)
        created_at = current.get("createdAt") or datetime.now().isoformat()
        self._update_task_record(task_id, {
            "name": name,
            "createdAt": created_at,
            "deleted": False,
        })
        return {"ok": True, "taskId": task_id, "name": name}

    def deleteTask(self, payload=None):
        payload = payload or {}
        task_id = str(payload.get("taskId") or "").strip()
        if not task_id:
            return {"ok": False, "message": "Task id is required."}
        with self._proc_lock:
            if task_id == self._current_task_id and self._is_proc_alive(self._current_proc):
                return {"ok": False, "message": "The running task cannot be deleted."}

        deleted_files = 0
        for summary in self._task_logs_by_id().get(task_id, []):
            path = _safe_task_log_path(summary.get("fileName"))
            if path is None:
                continue
            try:
                path.unlink(missing_ok=True)
                deleted_files += 1
            except OSError:
                pass
        for path in self._task_support_files(task_id):
            try:
                path.unlink(missing_ok=True)
                deleted_files += 1
            except OSError:
                pass

        self._clear_resume_record(task_id)
        current = self._get_task_record(task_id)
        self._update_task_record(task_id, {
            **current,
            "deleted": True,
        })
        return {"ok": True, "taskId": task_id, "deletedFiles": deleted_files}

    def listTaskLogs(self, payload=None):
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        try:
            limit = max(1, min(int((payload or {}).get("limit", 300)), 1000))
        except (TypeError, ValueError):
            limit = 300
        items: list[dict] = []
        for path in LOG_DIR.glob("download_*.log"):
            if not path.is_file():
                continue
            try:
                items.append(_read_task_log_summary(path))
            except Exception:
                continue
        items.sort(
            key=lambda item: (
                str(item.get("startedAt") or item.get("modifiedAt") or ""),
                str(item.get("fileName") or ""),
            ),
            reverse=True,
        )
        return {
            "ok": True,
            "items": items[:limit],
            "total": len(items),
            "logDir": str(LOG_DIR),
        }

    def retryTaskFromLog(self, payload=None):
        payload = payload or {}
        task_id = str(payload.get("taskId") or "").strip()
        summaries: list[dict] = []
        if task_id:
            summaries = list(self._task_logs_by_id().get(task_id, []))
        else:
            path = _safe_task_log_path(payload.get("logFile"))
            if path is None:
                return {"ok": False, "message": "Task log not found."}
            try:
                summaries = [_read_task_log_summary(path)]
            except Exception as exc:
                return {"ok": False, "message": f"Failed to read task log: {exc}"}
        if not summaries:
            return {"ok": False, "message": "Task log not found."}

        summaries.sort(
            key=lambda item: (
                str(item.get("startedAt") or item.get("modifiedAt") or ""),
                str(item.get("fileName") or ""),
            )
        )
        summary = summaries[-1]
        failed_codes: list[str] = []
        seen_failed: set[str] = set()
        for item in summaries:
            for code in item.get("failedCodes") or []:
                text = str(code)
                if text and text not in seen_failed:
                    seen_failed.add(text)
                    failed_codes.append(text)
        if not failed_codes:
            return {"ok": False, "message": "No failed stocks found in this task log."}

        provider = str(summary.get("provider") or "baostock").lower()
        if provider not in {"sina", "baostock"}:
            provider = "baostock"
        bar_type = str(summary.get("barType") or "daily")
        if bar_type not in {"daily", "5m", "15m", "30m", "60m"}:
            bar_type = "daily"
        start_date = str(summary.get("startDate") or "")
        end_date = str(summary.get("endDate") or start_date)
        source_task = str(summary.get("taskId") or task_id or "retry")[:8]
        task_name = str(payload.get("taskName") or "").strip()
        retry_payload = {
            "provider": provider,
            "category": "custom",
            "customCodes": failed_codes,
            "stockCount": len(failed_codes),
            "startDate": start_date,
            "endDate": end_date,
            "latestOnly": bool(summary.get("latestOnly")),
            "barType": bar_type,
            "retry": 3,
            "delay": 0.2,
            "taskName": task_name or f"Supplement_{source_task}",
            "groupName": f"Supplement_{source_task}",
            "logContext": {
                "downloadScope": "group",
                "dateMode": "single" if start_date == end_date else "range",
                "categoryLabel": task_name or f"Supplement_{source_task}",
                "categoryValue": "supplement",
                "providerLabel": "Sina Finance" if provider == "sina" else "BaoStock",
                "barTypeLabel": bar_type,
                "autoOpenFolder": True,
                "dataDir": "",
            },
        }
        result = self.runDownload(retry_payload)
        if result.get("ok"):
            result["count"] = len(failed_codes)
            result["sourceLog"] = str(summary.get("fileName") or "")
            result["sourceLogs"] = [
                str(item.get("fileName") or "")
                for item in summaries
            ]
        return result

    def parseFailedCodes(self, payload=None):
        """Extract stock codes that ended in 'failed' from an imported log."""
        text = str((payload or {}).get("logText") or "")
        codes = _extract_failed_codes(text)
        return {"ok": True, "codes": codes, "count": len(codes)}


    def testProviderConnection(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "sina"))
        try:
            from provider_registry import get_provider
            p = get_provider(provider)
            ok, msg = p.health_check()
            return {"ok": ok, "message": "Connected to data source" if ok else f"Connection failed: {msg}"}
        except Exception as e:
            return {"ok": False, "message": f"Data source unavailable: {e}"}


def _is_loopback_host(hostname: str | None) -> bool:
    return str(hostname or "").lower() in {"127.0.0.1", "localhost", "::1"}


def _is_allowed_browser_origin(origin: str | None) -> bool:
    if not origin:
        return True
    try:
        parsed = urlsplit(origin)
        return (
            parsed.scheme in {"http", "https"}
            and _is_loopback_host(parsed.hostname)
            and not parsed.username
            and not parsed.password
            and parsed.path in {"", "/"}
            and not parsed.query
            and not parsed.fragment
        )
    except ValueError:
        return False


def _is_allowed_host_header(value: str | None) -> bool:
    if not value:
        return True
    try:
        return _is_loopback_host(urlsplit(f"//{value}").hostname)
    except ValueError:
        return False


def _make_handler(api):
    class Handler(http.server.SimpleHTTPRequestHandler):
        _api = api

        def __init__(self, *args, **kwargs):
            if DIST_DIR.exists():
                static_dir = DIST_DIR
            elif PUBLIC_DIR.exists():
                static_dir = PUBLIC_DIR
            else:
                static_dir = APP_DIR
            super().__init__(*args, directory=str(static_dir), **kwargs)

        def end_headers(self):
            request_path = urlsplit(self.path).path
            if request_path == "/" or request_path.lower().endswith((".html", ".htm")):
                self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
                self.send_header("Pragma", "no-cache")
                self.send_header("Expires", "0")
            elif request_path.startswith("/assets/"):
                self.send_header("Cache-Control", "public, max-age=31536000, immutable")
            elif not request_path.startswith("/api/"):
                self.send_header("Cache-Control", "no-cache")
            super().end_headers()

        def do_OPTIONS(self):
            if not self._request_is_local():
                self.send_error(403)
                return
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_POST(self):
            if self.path.startswith("/api/"):
                if not self._request_is_local():
                    self.send_error(403)
                    return
                self._handle_api()
                return
            self.send_error(404)

        def _request_is_local(self):
            return (
                _is_allowed_browser_origin(self.headers.get("Origin"))
                and _is_allowed_host_header(self.headers.get("Host"))
            )

        def _cors(self):
            origin = self.headers.get("Origin")
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def _handle_api(self):
            method_name = self.path[len("/api/"):]
            method = getattr(self._api, method_name, None)
            if not method or method_name.startswith("_"):
                self.send_error(404)
                return
            try:
                length = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(length).decode("utf-8") if length else "{}"
                payload = json.loads(raw) if raw.strip() else {}
                result = method(payload)
                if result is None:
                    result = {"ok": False}
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": False, "message": str(e)}).encode("utf-8"))

        def log_message(self, fmt, *args):
            pass

    return Handler


def _start_http_server(api, ready=None):
    handler_cls = _make_handler(api)
    class ThreadedHTTPServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True

    httpd = ThreadedHTTPServer(("127.0.0.1", PORT), handler_cls)
    if ready:
        ready.set()
    httpd.serve_forever()


def find_browser():
    """Find Edge or Chrome for --app mode."""
    candidates = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%LocalAppData%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]
    for path in candidates:
        if Path(path).exists():
            return path
    # Fallback: try where command
    try:
        result = subprocess.run(["where", "msedge"], capture_output=True, text=True, timeout=5)
        if result.returncode == 0:
            path = result.stdout.strip().split("\n")[0].strip()
            if path:
                return path
        result = subprocess.run(["where", "chrome"], capture_output=True, text=True, timeout=5)
        if result.returncode == 0:
            path = result.stdout.strip().split("\n")[0].strip()
            if path:
                return path
    except Exception:
        pass
    return None


def _existing_server_ok() -> bool:
    import urllib.request
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{PORT}/api/getSettings",
            data=b"{}",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=2) as resp:
            return bool(json.loads(resp.read().decode("utf-8")).get("ok"))
    except Exception:
        return False


def _acquire_single_instance_mutex() -> bool:
    """Return False when another AShareKit process already owns the mutex."""
    global _single_instance_handle
    if sys.platform != "win32":
        return True

    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.argtypes = [
        ctypes.c_void_p,
        wintypes.BOOL,
        wintypes.LPCWSTR,
    ]
    kernel32.CreateMutexW.restype = wintypes.HANDLE
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL

    handle = kernel32.CreateMutexW(None, False, SINGLE_INSTANCE_MUTEX_NAME)
    if not handle:
        # Do not block startup if Windows cannot create the mutex.
        return True
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        kernel32.CloseHandle(handle)
        return False
    _single_instance_handle = handle
    return True


def _release_single_instance_mutex() -> None:
    global _single_instance_handle
    if sys.platform != "win32" or not _single_instance_handle:
        return

    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL
    kernel32.CloseHandle(_single_instance_handle)
    _single_instance_handle = None


def _activate_existing_app_window() -> bool:
    if sys.platform != "win32":
        return False

    import ctypes
    from ctypes import wintypes

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    matches: list[int] = []
    enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    @enum_proc_type
    def enum_proc(hwnd, _lparam):
        if not user32.IsWindowVisible(hwnd):
            return True
        title_len = user32.GetWindowTextLengthW(hwnd)
        if title_len <= 0:
            return True
        title = ctypes.create_unicode_buffer(title_len + 1)
        user32.GetWindowTextW(hwnd, title, title_len + 1)
        if title.value.strip() == APP_WINDOW_TITLE:
            matches.append(int(hwnd))
        return True

    user32.EnumWindows(enum_proc, 0)
    for hwnd in matches:
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
        return True
    return False


def _activate_or_launch_app_window() -> bool:
    global _last_app_window_launch_at
    with _app_window_lock:
        if _activate_existing_app_window():
            return True
        # A Chromium window can take a moment to appear. Prevent rapid repeated
        # launch requests from creating more than one app window.
        if time.monotonic() - _last_app_window_launch_at < 5.0:
            return True
        _last_app_window_launch_at = time.monotonic()
        if not _launch_app_window(f"http://127.0.0.1:{PORT}/index.html"):
            return False
        for _ in range(40):
            if _activate_existing_app_window():
                return True
            time.sleep(0.1)
        return True


def _notify_existing_instance(timeout: float = 5.0) -> bool:
    """Ask the running instance to restore or reopen its app window."""
    import urllib.request

    if _activate_existing_app_window():
        return True

    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            req = urllib.request.Request(
                f"http://127.0.0.1:{PORT}/api/openAppWindow",
                data=b"{}",
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=1) as resp:
                if bool(json.loads(resp.read().decode("utf-8")).get("ok")):
                    return True
        except Exception:
            pass
        time.sleep(0.25)
    return _activate_existing_app_window()


def _show_already_running_message() -> None:
    if sys.platform != "win32":
        return
    import ctypes

    ctypes.windll.user32.MessageBoxW(
        None,
        "AShareKit 已经在运行，但无法找到现有窗口。请从任务栏打开，或结束现有 AShareKit.exe 后重试。",
        APP_WINDOW_TITLE,
        0x00000040 | 0x00010000,  # MB_ICONINFORMATION | MB_SETFOREGROUND
    )


def _lock_browser_window(root_pid: int) -> None:
    """Size the app window to an exact 16:9 client area and disable resizing."""
    if sys.platform != "win32":
        return

    import ctypes
    from ctypes import wintypes

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    # Match the DPI-aware dimensions used by Chromium.
    try:
        user32.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        pass

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("cntUsage", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("th32DefaultHeapID", ctypes.c_size_t),
            ("th32ModuleID", wintypes.DWORD),
            ("cntThreads", wintypes.DWORD),
            ("th32ParentProcessID", wintypes.DWORD),
            ("pcPriClassBase", wintypes.LONG),
            ("dwFlags", wintypes.DWORD),
            ("szExeFile", wintypes.WCHAR * 260),
        ]

    class RECT(ctypes.Structure):
        _fields_ = [
            ("left", wintypes.LONG),
            ("top", wintypes.LONG),
            ("right", wintypes.LONG),
            ("bottom", wintypes.LONG),
        ]

    def process_tree_pids(pid: int) -> set[int]:
        parent_by_pid: dict[int, int] = {}
        kernel32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
        snapshot = kernel32.CreateToolhelp32Snapshot(0x00000002, 0)
        if snapshot == ctypes.c_void_p(-1).value:
            return {pid}
        try:
            entry = PROCESSENTRY32W()
            entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            if kernel32.Process32FirstW(snapshot, ctypes.byref(entry)):
                while True:
                    parent_by_pid[int(entry.th32ProcessID)] = int(entry.th32ParentProcessID)
                    if not kernel32.Process32NextW(snapshot, ctypes.byref(entry)):
                        break
        finally:
            kernel32.CloseHandle(snapshot)

        descendants = {pid}
        changed = True
        while changed:
            changed = False
            for child, parent in parent_by_pid.items():
                if parent in descendants and child not in descendants:
                    descendants.add(child)
                    changed = True
        return descendants

    def app_windows() -> list[int]:
        own_pids = process_tree_pids(root_pid)
        process_windows: list[int] = []
        fallback_windows: list[int] = []
        enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

        @enum_proc_type
        def enum_proc(hwnd, _lparam):
            if not user32.IsWindowVisible(hwnd):
                return True
            title_len = user32.GetWindowTextLengthW(hwnd)
            if title_len <= 0:
                return True
            title = ctypes.create_unicode_buffer(title_len + 1)
            user32.GetWindowTextW(hwnd, title, title_len + 1)
            window_title = title.value.strip()
            if APP_WINDOW_TITLE not in window_title:
                return True
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if int(pid.value) in own_pids:
                process_windows.append(int(hwnd))
            elif window_title == APP_WINDOW_TITLE:
                # Only use an exact-title fallback for Chromium process handoff.
                # A normal browser tab containing "AShareKit" must not be resized.
                fallback_windows.append(int(hwnd))
            return True

        user32.EnumWindows(enum_proc, 0)
        # Chromium can hand the new app window to an existing browser process.
        return process_windows or fallback_windows

    get_style = getattr(user32, "GetWindowLongPtrW", user32.GetWindowLongW)
    set_style = getattr(user32, "SetWindowLongPtrW", user32.SetWindowLongW)
    get_style.restype = ctypes.c_ssize_t
    set_style.restype = ctypes.c_ssize_t

    def apply_fixed_style(hwnd: int) -> None:
        style = int(get_style(hwnd, -16))
        ex_style = int(get_style(hwnd, -20))
        style &= ~(0x00040000 | 0x00010000)  # thick frame and maximize box
        set_style(hwnd, -16, style)
        set_style(hwnd, -20, ex_style)

        client = RECT(0, 0, APP_WINDOW_WIDTH, APP_WINDOW_HEIGHT)
        user32.AdjustWindowRectEx(ctypes.byref(client), style, False, ex_style)
        window_width = client.right - client.left
        window_height = client.bottom - client.top

        work = RECT()
        user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(work), 0)
        x = work.left + max(0, ((work.right - work.left) - window_width) // 2)
        y = work.top + max(0, ((work.bottom - work.top) - window_height) // 2)
        user32.SetWindowPos(
            hwnd,
            0,
            x,
            y,
            window_width,
            window_height,
            0x0020 | 0x0040,  # SWP_FRAMECHANGED | SWP_SHOWWINDOW
        )
        # Chromium's custom frame can report a client area that differs from
        # AdjustWindowRectEx by a few pixels; correct it against real metrics.
        for _ in range(3):
            current_client = RECT()
            if not user32.GetClientRect(hwnd, ctypes.byref(current_client)):
                break
            delta_width = APP_WINDOW_WIDTH - (current_client.right - current_client.left)
            delta_height = APP_WINDOW_HEIGHT - (current_client.bottom - current_client.top)
            if delta_width == 0 and delta_height == 0:
                break
            current_window = RECT()
            if not user32.GetWindowRect(hwnd, ctypes.byref(current_window)):
                break
            window_width = current_window.right - current_window.left + delta_width
            window_height = current_window.bottom - current_window.top + delta_height
            x = work.left + max(0, ((work.right - work.left) - window_width) // 2)
            y = work.top + max(0, ((work.bottom - work.top) - window_height) // 2)
            user32.SetWindowPos(
                hwnd,
                0,
                x,
                y,
                window_width,
                window_height,
                0x0020 | 0x0040,
            )

    for _ in range(80):
        windows = app_windows()
        if windows:
            for hwnd in windows:
                apply_fixed_style(hwnd)
            time.sleep(0.35)
            for hwnd in app_windows():
                apply_fixed_style(hwnd)
            return
        time.sleep(0.1)


def _launch_app_window(url: str) -> bool:
    browser = find_browser()
    if browser:
        try:
            BROWSER_PROFILE_DIR.mkdir(parents=True, exist_ok=True)
            process = subprocess.Popen(
                [browser, f"--app={url}", f"--window-size={APP_WINDOW_WIDTH},{APP_WINDOW_HEIGHT}",
                 f"--user-data-dir={BROWSER_PROFILE_DIR}",
                 "--no-first-run", "--no-default-browser-check",
                 "--disable-sync", "--disable-background-networking",
                 "--no-service-autorun", "--disable-component-update",
                 "--hide-crash-restore-bubble",
                 "--disable-features=msEdgeNewDeviceFre,msEdgeFREShowConsentScreenForSignedOutUser,"
                 "msEdgeRetriggerFREShowConsentScreenForSignedOutUser,msEdgeSignInAccountPickerFRE,"
                 "msEdgeFrePrelaunchSyncData,msEdgeSync,msEdgeSyncPromo,msEdgeSyncSettings,"
                 "msEdgeSignIn,msEdgeSignInFRE,msEdgeImplicitSignin,msEdgeIdentity,"
                 "msEdgeAccountPicker"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            threading.Thread(
                target=_lock_browser_window,
                args=(process.pid,),
                name="asharekit-window-lock",
                daemon=True,
            ).start()
            return True
        except Exception:
            pass
    try:
        return bool(webbrowser.open(url))
    except Exception:
        return False


def main():
    raw_args = sys.argv[1:]
    if raw_args and raw_args[0] == "--task-worker":
        from task_worker import run as run_task_worker
        return run_task_worker(raw_args[1:])

    parser = argparse.ArgumentParser(description="AShareKit Desktop")
    parser.add_argument("--dev", action="store_true", help="Vite dev mode")
    parser.add_argument("--browser", action="store_true", help="Open browser window")
    args = parser.parse_args()

    if not _acquire_single_instance_mutex():
        if not _notify_existing_instance():
            _show_already_running_message()
        return 0

    api = JsApi()
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    _cleanup_stale_task_files()

    # Start HTTP server on a daemon thread; the main loop keeps it alive.
    server_started = threading.Event()
    server_errors: list[Exception] = []

    def start_server_and_signal():
        try:
            _start_http_server(api, ready=server_started)
        except Exception as exc:
            server_errors.append(exc)
            server_started.set()

    t = threading.Thread(target=start_server_and_signal, daemon=True)
    t.start()
    server_started.wait()
    if server_errors:
        if _existing_server_ok():
            if args.dev:
                print(f"API server already running: http://127.0.0.1:{PORT}")
                return 0
            if not _activate_existing_app_window():
                _show_already_running_message()
            print("AShareKit already running; no second window was opened")
            return 0
        print(f"Failed to start API server: {server_errors[0]}", file=sys.stderr)
        return 1

    if not args.dev and not (DIST_DIR / "index.html").exists():
        print(
            "Frontend build missing: dist/index.html not found. Run npm run build:web or npm run package:win first.",
            file=sys.stderr,
        )
        return 1

    if args.dev:
        print(f"API server started: http://127.0.0.1:{PORT}")
        print("Start the frontend first: npm run dev:web")
        print("Then open: http://localhost:5173")
        print("Press Ctrl+C to exit")
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            return
        return

    url = f"http://127.0.0.1:{PORT}/index.html"
    _launch_app_window(url)

    print("AShareKit started. Keep this window open.")
    print(f"If the browser did not open, visit: {url}")
    print("Press Ctrl+C to exit")

    # Keep server running
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nAShareKit exiting...")
        # Force exit (daemon threads will be killed)
        os._exit(0)


if __name__ == "__main__":
    freeze_support()
    raise SystemExit(main())
