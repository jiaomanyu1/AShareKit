#!/usr/bin/env python3
import argparse
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IS_FROZEN = getattr(sys, "frozen", False)

if IS_FROZEN:
    sys.path.insert(0, str(ROOT))
    sys.path.insert(0, str(ROOT / "backend"))
    APP_DIR = Path(sys._MEIPASS)
    DATA_DIR = APP_DIR / "backend" / "data"
else:
    APP_DIR = ROOT.parent
    DATA_DIR = ROOT / "data"

TMP_DIR = DATA_DIR / "tmp"
LOG_DIR = DATA_DIR / "logs"

# Force PyInstaller to bundle data backend dependencies
import baostock  # noqa: F401

DIST_DIR = APP_DIR / "dist"
SETTINGS_DIR = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming")) / "AShareKit"
SETTINGS_PATH = SETTINGS_DIR / "settings.json"

PORT = 8560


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
                TMP_DIR.mkdir(parents=True, exist_ok=True)
                sp.write_text(json.dumps({
                    "task_id": tid, "running": False, "paused": False,
                    "message": f"任务异常: {e}",
                    "processed": 0, "total": 0, "ok": 0, "skip": 0, "fail": 0,
                    "percent": 0, "outDir": ""
                }, ensure_ascii=False, indent=2), "utf-8")
        except Exception:
            pass


class JsApi:
    def __init__(self):
        self._current_task_id = ""
        self._current_proc = None
        self._proc_lock = threading.Lock()
        self._settings_cache = None

    def _settings(self):
        if self._settings_cache is not None:
            return self._settings_cache
        defaults = {"locale": "zh-CN", "autoOpenFolder": True, "customDataDir": ""}
        try:
            if SETTINGS_PATH.exists():
                raw = json.loads(SETTINGS_PATH.read_text("utf-8"))
                locale = raw.get("locale", "zh-CN")
                if locale not in ("zh-CN", "en-US"):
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
        SETTINGS_DIR.mkdir(parents=True, exist_ok=True)
        SETTINGS_PATH.write_text(json.dumps(next_settings, ensure_ascii=False, indent=2), "utf-8")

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

    def _to_display_path(self, abs_path):
        if not abs_path:
            return abs_path
        try:
            rel = os.path.relpath(abs_path, str(ROOT))
            if not rel.startswith(".."):
                return rel.replace("\\", "/")
        except ValueError:
            pass
        return abs_path

    def _status_path(self, task_id):
        return TMP_DIR / f"{task_id}.status.json"

    def _control_path(self, task_id):
        return TMP_DIR / f"{task_id}.control.json"

    def _stock_cache_path(self, provider):
        return TMP_DIR / f"stocks-cache-{provider}.json"

    def _bundled_stock_cache_path(self, provider):
        return DATA_DIR / "bootstrap" / f"stocks-cache-{provider}.json"

    def _write_control(self, task_id, command):
        if not task_id:
            return
        TMP_DIR.mkdir(parents=True, exist_ok=True)
        self._control_path(task_id).write_text(json.dumps({"command": command}, ensure_ascii=False), "utf-8")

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
            "message": "正在启动下载任务…",
            "processed": 0, "total": 0, "ok": 0, "skip": 0, "fail": 0,
            "percent": 0,
            "outDir": self._to_display_path(self._resolve_data_dir()),
        }
        current = {}
        if status_path.exists():
            try:
                current = json.loads(status_path.read_text("utf-8"))
            except Exception:
                pass
        merged = {**defaults, **current, **patch}
        status_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2), "utf-8")

    def _sanitize_folder_part(self, text, max_len=36):
        cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", str(text or "未命名"))
        cleaned = re.sub(r"\s+", "", cleaned)
        cleaned = re.sub(r"\.+$", "", cleaned)
        return (cleaned or "未命名")[:max_len]

    def _resolve_provider_folder_part(self, payload):
        log_ctx = payload.get("logContext") or {}
        from_ui = log_ctx.get("providerLabel", "") if isinstance(log_ctx, dict) else ""
        provider_key = str(payload.get("provider", "baostock")).lower()
        fallback = {"baostock": "BaoStock", "akshare": "AKShare"}
        raw = from_ui or fallback.get(provider_key, provider_key)
        raw = re.sub(r"[（(][^）)]*[）)]", "", raw).strip()
        return self._sanitize_folder_part(raw or "未知数据源", 24)

    def _build_download_out_dir(self, base_dir, payload=None):
        if payload is None:
            payload = {}
        now = datetime.now()
        date_folder = f"{now.year}_{now.month:02d}_{now.day:02d}"
        time_part = f"{now.hour:02d}{now.minute:02d}{now.second:02d}"
        group = self._sanitize_folder_part(payload.get("groupName", ""))
        count = f"{int(payload.get('stockCount', 0))}只"
        provider_part = self._resolve_provider_folder_part(payload)
        bar_labels = {"daily": "日线", "5m": "5分钟线", "15m": "15分钟线", "30m": "30分钟线", "60m": "60分钟线"}
        bar_label = bar_labels.get(payload.get("barType", "daily"), "日线")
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

    def _spawn_python(self, args):
        if IS_FROZEN:
            import threading
            t = threading.Thread(target=_run_task_worker_frozen, args=(args,), daemon=True)
            t.start()
            return t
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
        cache_path = self._stock_cache_path(provider)
        bundled_path = self._bundled_stock_cache_path(provider)
        TMP_DIR.mkdir(parents=True, exist_ok=True)

        # 1. Try runtime cache
        if not force_refresh and cache_path.exists():
            try:
                parsed = json.loads(cache_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list):
                    return {"ok": True, "items": parsed["items"]}
            except Exception:
                pass

        # 2. Try bundled cache
        if bundled_path.exists():
            try:
                parsed = json.loads(bundled_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list):
                    cache_path.write_text(json.dumps(parsed, ensure_ascii=False, indent=2), "utf-8")
                    return {"ok": True, "items": parsed["items"]}
            except Exception:
                pass

        # 3. Fallback: try to import bundled stocks_query (might fail in frozen)
        try:
            return self._load_stock_catalog_from_query(provider)
        except Exception as e:
            return {"ok": False, "items": [], "message": f"股票列表加载失败: {e}"}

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
            cache_path.write_text(
                json.dumps({"updatedAt": int(time.time() * 1000), "items": parsed["items"]},
                          ensure_ascii=False, indent=2), "utf-8")
            return {"ok": True, "items": parsed["items"]}
        msg = parsed.get("message", "股票列表加载失败") if parsed else "无法解析 stocks_query.py 输出"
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

    def saveSettings(self, payload=None):
        if payload is None:
            payload = {}
        current = dict(self._settings())
        if payload.get("locale") in ("zh-CN", "en-US"):
            current["locale"] = payload["locale"]
        if isinstance(payload.get("autoOpenFolder"), bool):
            current["autoOpenFolder"] = payload["autoOpenFolder"]
        if "dataDir" in payload:
            raw = str(payload.get("dataDir") or "").strip()
            if not raw:
                current["customDataDir"] = ""
            else:
                resolved = os.path.normpath(os.path.abspath(raw))
                if not os.path.isabs(resolved):
                    return {"ok": False, "message": "数据目录必须是绝对路径"}
                try:
                    Path(resolved).mkdir(parents=True, exist_ok=True)
                except Exception as e:
                    return {"ok": False, "message": f"无法创建目录: {e}"}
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
        provider = str(payload.get("provider", "baostock"))
        category = str(payload.get("category", "all"))
        query = str(payload.get("query", "")).strip().lower()
        page = max(int(payload.get("page", 1)), 1)
        page_size = max(int(payload.get("pageSize", 20)), 1)
        force_refresh = bool(payload.get("forceRefresh", False))
        loaded = self._load_stock_catalog(provider, force_refresh)
        if not loaded.get("ok"):
            return {"ok": False, "total": 0, "items": [], "message": loaded.get("message", "股票列表加载失败")}
        rows = [s for s in loaded["items"] if self._in_category(str(s.get("code", "")), category)]
        if query:
            rows = [s for s in rows if query in str(s.get("code", "")).lower() or query in str(s.get("name", "")).lower()]
        total = len(rows)
        start = (page - 1) * page_size
        items = rows[start:start + page_size]
        return {"ok": True, "total": total, "items": items}

    def refreshStocks(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "baostock"))
        # 股票名称几乎不变，从内置缓存加载即可
        bundled_path = self._bundled_stock_cache_path(provider)
        runtime_path = self._stock_cache_path(provider)
        TMP_DIR.mkdir(parents=True, exist_ok=True)
        # 先尝试运行时缓存
        if runtime_path.exists():
            try:
                parsed = json.loads(runtime_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list):
                    return {"ok": True, "total": len(parsed["items"]), "message": "刷新完成"}
            except Exception:
                pass
        # 再尝试内置缓存
        if bundled_path.exists():
            try:
                parsed = json.loads(bundled_path.read_text("utf-8").lstrip("\ufeff"))
                if isinstance(parsed.get("items"), list):
                    runtime_path.write_text(json.dumps(parsed, ensure_ascii=False, indent=2), "utf-8")
                    return {"ok": True, "total": len(parsed["items"]), "message": "刷新完成"}
            except Exception:
                pass
        return {"ok": False, "total": 0, "message": f"无内置股票数据({provider})"}

    def runDownload(self, payload=None):
        if payload is None:
            payload = {}
        with self._proc_lock:
            if self._is_proc_alive(self._current_proc):
                return {"ok": False, "message": "已有任务在运行，请先暂停或停止。", "taskId": self._current_task_id}
        script = str(ROOT / "task_worker.py")
        task_id = str(uuid.uuid4())
        args = [script, "--task-id", task_id]

        # 从内置缓存获取股票代码列表，worker 不再需要联网查股票列表
        provider_name = str(payload.get("provider", "baostock"))
        category = str(payload.get("category", "all"))
        custom_codes = payload.get("customCodes")
        if custom_codes:
            codes = custom_codes
        else:
            catalog = self._load_stock_catalog(provider_name, force_refresh=False)
            if catalog.get("ok"):
                all_codes = [s["code"] for s in catalog["items"] if self._in_category(str(s.get("code", "")), category)]
                limit = payload.get("limit", 0)
                codes = all_codes[:limit] if limit else all_codes
            else:
                codes = []
        if codes:
            args += ["--custom-codes", ",".join(str(c) for c in codes)]
            args += ["--category", "custom"]
        else:
            args += ["--provider", provider_name]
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
        download_out_dir_rel = self._to_display_path(download_out_dir)
        args += ["--out-dir", download_out_dir]
        TMP_DIR.mkdir(parents=True, exist_ok=True)
        ui_meta_path = TMP_DIR / f"{task_id}.meta.json"
        ui_meta = {**payload, "taskId": task_id, "outDir": download_out_dir_rel,
                    "outDirAbs": download_out_dir, "startedAt": datetime.now().isoformat()}
        ui_meta_path.write_text(json.dumps(ui_meta, ensure_ascii=False, indent=2), "utf-8")
        args += ["--ui-meta", str(ui_meta_path)]
        # 传递相同的 tmp 目录，确保子进程读写同一份状态文件
        args += ["--tmp-dir", str(TMP_DIR)]
        self._write_task_status(task_id, {"running": True, "message": "正在启动后台下载进程…", "outDir": download_out_dir_rel})
        try:
            proc = self._spawn_python(args)
        except Exception as e:
            return {"ok": False, "message": f"无法启动下载进程: {e}"}
        with self._proc_lock:
            self._current_task_id = task_id
            self._current_proc = proc
        return {"ok": True, "message": "任务已启动", "taskId": task_id, "outDir": download_out_dir_rel}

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
                        if not status.get("message") or "初始化" in status.get("message", ""):
                            status["message"] = "任务已结束（进程已退出）"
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
        self._write_control(str(task_id or self._current_task_id), "stop")
        return {"ok": True}

    def openDataDir(self, _payload=None):
        target = self._resolve_data_dir()
        Path(target).mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(target)

    def openFolder(self, folder_path=None):
        if not folder_path:
            return {"ok": False, "message": "路径为空"}
        raw = str(folder_path).strip()
        target = os.path.normpath(raw) if os.path.isabs(raw) else str(ROOT / raw.replace("/", "\\"))
        Path(target).mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(target)
        return {"ok": True}

    def pickDataDir(self, _payload=None):
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            folder = filedialog.askdirectory(title="选择数据下载目录")
            root.destroy()
            if folder:
                return {"ok": True, "path": os.path.normpath(folder)}
        except Exception:
            pass
        return {"ok": False, "canceled": True}

    def exportLog(self, _payload=None):
        src = LOG_DIR / "runtime.log"
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        if not src.exists():
            src.write_text("AShareKit runtime log\n", "utf-8")
        return str(src)


    def testProviderConnection(self, payload=None):
        if payload is None:
            payload = {}
        provider = str(payload.get("provider", "baostock"))
        try:
            from provider_registry import get_provider
            p = get_provider(provider)
            ok, msg = p.health_check()
            return {"ok": ok, "message": "数据源连接正常" if ok else f"连接失败: {msg}"}
        except Exception as e:
            return {"ok": False, "message": f"数据源不可用: {e}"}


def _make_handler(api):
    class Handler(http.server.SimpleHTTPRequestHandler):
        _api = api

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(APP_DIR), **kwargs)

        def do_OPTIONS(self):
            self.send_response(200)
            self._cors()
            self.end_headers()

        def do_POST(self):
            if self.path.startswith("/api/"):
                self._handle_api()
                return
            self.send_error(404)

        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def _handle_api(self):
            method_name = self.path[len("/api/"):]
            method = getattr(self._api, method_name, None)
            if not method:
                self.send_error(404)
                return
            try:
                length = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(length).decode("utf-8") if length else "{}"
                payload = json.loads(raw) if raw.strip() else {}
                result = method(payload)
                if result is None:
                    result = {"ok": True}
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


def _start_http_server(api):
    handler_cls = _make_handler(api)
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler_cls)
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


def main():
    parser = argparse.ArgumentParser(description="AShareKit Desktop")
    parser.add_argument("--dev", action="store_true", help="Vite 开发模式")
    args = parser.parse_args()

    api = JsApi()

    # Start HTTP server on a non-daemon thread so it stays alive
    server_started = threading.Event()

    def start_server_and_signal():
        _start_http_server(api)
        server_started.set()

    t = threading.Thread(target=start_server_and_signal, daemon=False)
    t.start()
    time.sleep(0.3)

    if args.dev:
        print(f"API 服务器已启动: http://127.0.0.1:{PORT}")
        print(f"请先启动: npm run dev:web")
        print(f"然后打开: http://localhost:5173")
        print("按 Ctrl+C 退出")
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            return
        return

    url = f"http://127.0.0.1:{PORT}/dist/index.html"

    # Try Edge/Chrome --app mode
    browser = find_browser()
    if browser:
        try:
            subprocess.Popen(
                [browser, f"--app={url}", "--no-first-run", "--no-default-browser-check"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
        except Exception:
            browser = None

    if not browser:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    print(f"AShareKit 已启动，请勿关闭此窗口")
    print(f"浏览器未自动打开请手动访问: {url}")
    print("按 Ctrl+C 退出")

    # Keep server running
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nAShareKit 正在退出...")
        # Force exit (daemon threads will be killed)
        os._exit(0)


if __name__ == "__main__":
    main()
