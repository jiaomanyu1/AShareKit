from __future__ import annotations

import argparse
import json
import os
import tempfile
import time
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

from core.csv_writer import write_stock_csv
from provider_registry import get_provider

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
TMP_DIR = DATA_DIR / "tmp"
OUT_DIR = DATA_DIR / "daily" / "nofq"
LOG_DIR = DATA_DIR / "logs"
RUNTIME_LOG = LOG_DIR / "runtime.log"

_STATUS_WRITE_INTERVAL = 0.5
_last_status_write = 0.0


def _write_json_atomic(path: Path, data: dict) -> None:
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


BAR_TYPE_LABELS = {
    "daily": "Daily",
    "5m": "5 min",
    "15m": "15 min",
    "30m": "30 min",
    "60m": "60 min",
}

PROVIDER_LABELS = {
    "baostock": "BaoStock (free)",
}

NO_DATA_DETAIL_CAP = 200

CATEGORY_LABELS = {
    "all": "All A-shares",
    "mainboard": "Main board",
    "chinext": "ChiNext",
    "star": "STAR Market",
    "custom": "Custom list (single stock/watchlist)",
}


@dataclass
class TaskStatus:
    task_id: str
    running: bool
    paused: bool
    message: str
    processed: int
    total: int
    ok: int
    skip: int
    fail: int
    percent: float
    outDir: str
    noDataDetails: list[dict[str, str]] = field(default_factory=list)
    noDataCount: int = 0
    failReason: str = ""
    finished: bool = False
    failed: bool = False
    resumeAvailable: bool = False


def no_data_reason(
    code: str,
    listed_on_end: set[str],
    start_date: str,
    end_date: str,
    bar_type: str,
) -> str:
    bar_label = BAR_TYPE_LABELS.get(bar_type, bar_type)
    if code not in listed_on_end:
        return "Security was not listed on the end date or has been delisted"
    if start_date == end_date:
        return f"No {bar_label} data for {start_date} (possibly suspended or non-trading day)"
    return f"No {bar_label} data for {start_date}~{end_date} (possibly suspended or no trades)"


def summarize_fail_reasons(fail_reasons: dict[str, int]) -> str:
    if not fail_reasons:
        return ""
    return max(fail_reasons.items(), key=lambda item: item[1])[0]


def format_task_done_message(task: TaskStatus) -> str:
    if task.noDataCount > 0:
        parts = [f"{d['code']} ({d['reason']})" for d in task.noDataDetails[:5]]
        summary = "; ".join(parts)
        if task.noDataCount > len(task.noDataDetails):
            summary += f" and {task.noDataCount} more"
        return f"Task completed: OK {task.ok}, no data {task.skip}: {summary}, failed {task.fail}"
    return f"Task completed: OK {task.ok}, skipped {task.skip}, failed {task.fail}"


def parse_args(args: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AShareKit task worker")
    parser.add_argument("--task-id", required=True)
    parser.add_argument("--provider", default="baostock")
    parser.add_argument("--category", default="all")
    parser.add_argument("--custom-codes", default="")
    parser.add_argument("--codes-file", default="", help="stock code list file (JSON array) to avoid long command lines")
    parser.add_argument("--latest", action="store_true")
    parser.add_argument("--start", default="")
    parser.add_argument("--end", default="")
    # limit=0 means unlimited (count determined by category result)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--retry", type=int, default=2)
    parser.add_argument("--delay", type=float, default=0.2)
    parser.add_argument("--out-dir", default="")
    parser.add_argument("--bar-type", default="daily", choices=["daily", "5m", "15m", "30m", "60m"])
    parser.add_argument("--ui-meta", default="", help="path to task metadata JSON sent by the UI")
    parser.add_argument("--tmp-dir", default="", help="temp directory (status/control file location)")
    parser.add_argument("--log-dir", default="", help="log directory")
    parser.add_argument("--resume", action="store_true", help="resume from the saved processed offset")
    return parser.parse_args(args)


def write_status(task_id: str, status: TaskStatus) -> None:
    _write_json_atomic(TMP_DIR / f"{task_id}.status.json", asdict(status))


def write_status_throttled(task_id: str, status: TaskStatus, force: bool = False) -> None:
    global _last_status_write
    now = time.monotonic()
    if not force and now - _last_status_write < _STATUS_WRITE_INTERVAL:
        return
    _last_status_write = now
    write_status(task_id, status)


def read_control(task_id: str) -> dict:
    ctrl = TMP_DIR / f"{task_id}.control.json"
    if not ctrl.exists():
        return {"command": "run"}
    try:
        return json.loads(ctrl.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {"command": "run"}


def load_status(task_id: str) -> TaskStatus | None:
    path = TMP_DIR / f"{task_id}.status.json"
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    try:
        return TaskStatus(
            task_id=str(data.get("task_id") or task_id),
            running=bool(data.get("running", False)),
            paused=bool(data.get("paused", False)),
            message=str(data.get("message", "")),
            processed=int(data.get("processed", 0) or 0),
            total=int(data.get("total", 0) or 0),
            ok=int(data.get("ok", 0) or 0),
            skip=int(data.get("skip", 0) or 0),
            fail=int(data.get("fail", 0) or 0),
            percent=float(data.get("percent", 0) or 0),
            outDir=str(data.get("outDir", "")),
            noDataDetails=list(data.get("noDataDetails") or []),
            noDataCount=int(data.get("noDataCount", 0) or 0),
            failReason=str(data.get("failReason", "")),
            finished=bool(data.get("finished", False)),
            failed=bool(data.get("failed", False)),
            resumeAvailable=bool(data.get("resumeAvailable", False)),
        )
    except (TypeError, ValueError):
        return None


def normalize_code(code: str) -> str:
    text = code.strip().lower().replace("_", ".")
    if not text:
        return ""
    if "." in text:
        return text
    if len(text) == 8 and text[:2] in ("sh", "sz", "bj") and text[2:].isdigit():
        return f"{text[:2]}.{text[2:]}"
    if text.startswith("6"):
        return f"sh.{text}"
    if text.startswith("0") or text.startswith("3"):
        return f"sz.{text}"
    if text.startswith("8") or text.startswith("4") or text.startswith("9"):
        return f"bj.{text}"
    return text


def in_category(code: str, category: str) -> bool:
    if category == "all":
        return True
    if category == "mainboard":
        return code.startswith("sh.600") or code.startswith("sh.601") or code.startswith("sh.603") or code.startswith("sh.605") or code.startswith("sz.000") or code.startswith("sz.001")
    if category == "chinext":
        return code.startswith("sz.300")
    if category == "star":
        return code.startswith("sh.688") or code.startswith("sh.689")
    return True


def start_task_log(task_id: str) -> Path:
    """Create a fresh log file for this download; never overwrite earlier logs."""
    global RUNTIME_LOG
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_id = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in task_id)[:16] or "task"
    base = f"download_{stamp}_{safe_id}"
    path = LOG_DIR / f"{base}.log"
    suffix = 2
    while path.exists():
        path = LOG_DIR / f"{base}_{suffix}.log"
        suffix += 1
    path.write_text("", encoding="utf-8")
    RUNTIME_LOG = path
    return path


def write_log(line: str) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    with RUNTIME_LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def load_ui_meta(path: str) -> dict:
    if not path:
        return {}
    meta_path = Path(path)
    if not meta_path.exists():
        return {}
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _format_codes_preview(codes: list[str], max_show: int = 30) -> str:
    if not codes:
        return "(none)"
    shown = codes[:max_show]
    text = ", ".join(shown)
    if len(codes) > max_show:
        text += f" ... {len(codes)} stocks total"
    return text


def _normalize_many(raw_codes) -> list[str]:
    result: list[str] = []
    for code in raw_codes:
        normalized = normalize_code(str(code))
        if normalized:
            result.append(normalized)
    return result


def _codes_file_preview(args: argparse.Namespace) -> list[str]:
    """Best-effort preview from --codes-file so task logs show the actual code count."""
    if not args.codes_file:
        return []
    try:
        raw = json.loads(Path(args.codes_file).read_text(encoding="utf-8"))
    except Exception:
        return []
    if not isinstance(raw, list):
        return []
    return _normalize_many(raw)


def _describe_scope(args: argparse.Namespace, ui_meta: dict) -> str:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    scope = str(log_ctx.get("downloadScope", ""))
    if scope == "single":
        stock = log_ctx.get("singleStock") if isinstance(log_ctx.get("singleStock"), dict) else {}
        code = str(stock.get("code", "")).strip()
        name = str(stock.get("name", "")).strip()
        if code and name and name != code:
            return f"Single stock {code} ({name})"
        return f"Single stock {code or 'unspecified'}"
    if scope == "group":
        label = str(log_ctx.get("categoryLabel", "")).strip()
        if label:
            return f"Category/watchlist: {label}"
    return CATEGORY_LABELS.get(args.category, args.category)


def _describe_date_range(args: argparse.Namespace, ui_meta: dict) -> str:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    date_mode = str(log_ctx.get("dateMode", ""))
    end_date = args.end or date.today().isoformat()
    start_date = args.start or (date.today() - timedelta(days=365)).isoformat()
    if args.latest:
        return f"Latest only ({end_date})"
    mode_hint = "single day" if date_mode == "single" else ("range" if date_mode == "range" else "")
    if start_date == end_date:
        return f"{start_date}{f' ({mode_hint})' if mode_hint else ''}"
    return f"{start_date} ~ {end_date}{f' ({mode_hint})' if mode_hint else ''}"


def format_task_start_lines(args: argparse.Namespace, ui_meta: dict) -> list[str]:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    provider_label = str(log_ctx.get("providerLabel") or PROVIDER_LABELS.get(args.provider, args.provider))
    bar_label = str(log_ctx.get("barTypeLabel") or BAR_TYPE_LABELS.get(args.bar_type, args.bar_type))
    scope_desc = _describe_scope(args, ui_meta)
    date_desc = _describe_date_range(args, ui_meta)
    out_dir = str(ui_meta.get("outDir") or args.out_dir or OUT_DIR)
    group_name = str(ui_meta.get("groupName", "")).strip()
    stock_count = ui_meta.get("stockCount")
    custom_codes = _codes_file_preview(args)
    if not custom_codes and isinstance(ui_meta.get("customCodes"), list):
        custom_codes = _normalize_many(ui_meta["customCodes"])
    if not custom_codes:
        custom_codes = _normalize_many(str(args.custom_codes or "").split(","))

    lines = [
        "=" * 72,
        f"[Task start] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}  task_id={args.task_id}",
        "[Task target]",
        f"  Content: {bar_label} K-line market data",
        f"  Scope: {scope_desc}",
        f"  Date range: {date_desc}",
        f"  Data source: {provider_label} ({args.provider})",
        f"  Output directory: {out_dir}",
    ]
    if group_name:
        lines.append(f"  Output folder group name: {group_name}")
    if stock_count is not None:
        lines.append(f"  Estimated stock count: {stock_count}")
    if args.category == "custom" or custom_codes:
        lines.append(f"  Custom stock list: {_format_codes_preview(custom_codes)}")
    wl = log_ctx.get("watchlistGroup")
    if isinstance(wl, dict) and wl.get("name"):
        wl_codes = wl.get("codes") if isinstance(wl.get("codes"), list) else []
        lines.append(f"  Watchlist group: {wl.get('name')} (id={wl.get('id', '')})")
        lines.append(f"  Watchlist codes: {_format_codes_preview([str(c) for c in wl_codes])}")

    lines.extend(
        [
            "[UI configuration]",
            f"  Download scope mode: {'single stock' if log_ctx.get('downloadScope') == 'single' else 'category/watchlist' if log_ctx.get('downloadScope') == 'group' else '(not reported)'}",
            f"  Date mode: {'single day' if log_ctx.get('dateMode') == 'single' else 'date range' if log_ctx.get('dateMode') == 'range' else '(not reported)'}",
            f"  UI category label: {log_ctx.get('categoryLabel', '(not reported)')} (value={log_ctx.get('categoryValue', args.category)})",
            f"  Bar type: {bar_label} ({args.bar_type})",
            f"  Data root: {log_ctx.get('dataDir', '(not reported)')}",
            f"  Auto open folder after download: {'yes' if log_ctx.get('autoOpenFolder') else 'no'}",
            "[Background task parameters]",
            f"  category={args.category}  limit={args.limit or 'unlimited'}  retry={args.retry}  delay={args.delay}s",
            f"  latest_only={args.latest}  custom_codes_count={len(custom_codes)}",
            "-" * 72,
        ]
    )
    return lines


def log_task_start(args: argparse.Namespace, ui_meta: dict | None = None) -> None:
    log_path = start_task_log(args.task_id)
    meta = ui_meta or {}
    for line in format_task_start_lines(args, meta) + [f"[Log file] {log_path}"]:
        write_log(line)


def check_control_and_update(task: TaskStatus, task_id: str) -> tuple[bool, str]:
    """Check the control command and update task status; returns (should_stop, command)."""
    ctrl = read_control(task_id)
    cmd = str(ctrl.get("command", "run"))
    if cmd == "stop":
        task.running = False
        task.finished = False
        task.failed = False
        task.message = "Task stopped"
        task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
        write_status(task_id, task)
        return True, cmd
    if cmd == "pause":
        task.paused = True
        task.message = f"Task paused ({task.processed}/{task.total} done)"
        write_status(task_id, task)
        time.sleep(0.5)
        return False, cmd
    task.paused = False
    return False, cmd


def run(raw_args: list[str] | None = None) -> int:
    args = parse_args(raw_args)
    if args.tmp_dir:
        global TMP_DIR
        TMP_DIR = Path(args.tmp_dir)
    if args.log_dir:
        global LOG_DIR
        LOG_DIR = Path(args.log_dir)
    ui_meta = load_ui_meta(args.ui_meta)
    log_task_start(args, ui_meta)
    out_dir = Path(args.out_dir).expanduser() if args.out_dir else OUT_DIR

    resume_offset = 0
    if args.resume:
        task = load_status(args.task_id)
        if task is None:
            raise RuntimeError("Saved task status is missing; cannot resume.")
        resume_offset = max(0, int(task.processed))
        task.message = f"Resuming task from {resume_offset}/{task.total}..."
    else:
        task = TaskStatus(
            task_id=args.task_id,
            running=True,
            paused=False,
            message="Starting task...",
            processed=0,
            total=0,
            ok=0,
            skip=0,
            fail=0,
            percent=0.0,
            outDir=str(out_dir),
        )
    task.running = True
    task.paused = False
    task.finished = False
    task.failed = False
    task.resumeAvailable = False
    task.outDir = str(out_dir)
    write_status(args.task_id, task)

    session_open = False
    try:
        provider = get_provider(args.provider)
        provider.begin_session()
        session_open = True

        # Custom code mode: codes come from the local cache; skip health check / listing query
        custom_codes = _normalize_many(args.custom_codes.split(","))
        if args.codes_file:
            try:
                file_codes = json.loads(Path(args.codes_file).read_text(encoding="utf-8"))
            except Exception as exc:
                raise RuntimeError(f"Failed to read stock code list file: {exc}") from exc
            if not isinstance(file_codes, list):
                raise RuntimeError("Stock code list file is invalid; expected a JSON array")
            custom_codes = _normalize_many(file_codes)
        listed_on_end: set[str] = set()
        code_name_map: dict[str, str] = {}
        if args.category == "custom":
            codes = custom_codes
            listed_on_end = set(codes)
            code_name_map = {c: c for c in codes}
            meta_names = ui_meta.get("codeNameMap")
            if isinstance(meta_names, dict):
                meta_name_by_code: dict[str, str] = {}
                for key, value in meta_names.items():
                    normalized_key = normalize_code(str(key))
                    if normalized_key:
                        meta_name_by_code[normalized_key] = str(value)
                for code in codes:
                    name = meta_name_by_code.get(code)
                    if name:
                        code_name_map[code] = name
            task.total = len(codes)
            task.message = f"Loaded {len(codes)} custom stocks, preparing download..."
            write_status(args.task_id, task)
        else:
            task.message = "Connecting to data source and loading stock list..."
            write_status(args.task_id, task)
            should_stop, _ = check_control_and_update(task, args.task_id)
            if should_stop:
                return 0

        end_date = args.end or date.today().isoformat()
        start_date = args.start or (date.today() - timedelta(days=365)).isoformat()
        if args.latest:
            start_date = end_date

        if args.category != "custom":
            task.message = "Loading stock list, please wait..."
            write_status(args.task_id, task)
            should_stop, _ = check_control_and_update(task, args.task_id)
            if should_stop:
                return 0
            stock_rows = provider.list_codes_with_name(end_date)
            all_codes: list[str] = []
            for row in stock_rows:
                code = str(row.get("code") or "").strip()
                if not code:
                    continue
                listed_on_end.add(code)
                code_name_map.setdefault(code, str(row.get("name") or code))
                if in_category(code, args.category):
                    all_codes.append(code)
            codes = all_codes
        if args.limit and args.limit > 0:
            codes = codes[: args.limit]

        if not codes:
            if args.category == "custom":
                raise RuntimeError("Custom stock list is empty or invalid; add valid stock codes first")
            raise RuntimeError("No stock list retrieved; data source may be unavailable or no quotes on this date")

        task.total = len(codes)
        resume_offset = min(resume_offset, task.total)
        if args.resume:
            task.processed = resume_offset
            task.percent = round((resume_offset / max(task.total, 1)) * 100, 2)
            task.message = f"Resuming task from {resume_offset}/{task.total}..."
        else:
            task.message = f"Task initialized: {len(codes)} stocks in total"
        write_status(args.task_id, task)
        write_log(f"[Task ready] Actual stocks to download: {len(codes)}, category={args.category}")
        # Check the control command
        should_stop, _ = check_control_and_update(task, args.task_id)
        if should_stop:
            return 0

        fail_reasons: dict[str, int] = {}
        for idx, code in enumerate(codes, start=1):
            while True:
                should_stop, cmd = check_control_and_update(task, args.task_id)
                if should_stop:
                    return 0
                if cmd == "pause":
                    continue
                break
            if idx <= resume_offset:
                continue

            task.message = f"Downloading {code} ({idx}/{len(codes)})"
            task.percent = round(((idx - 1) / max(task.total, 1)) * 100, 2)
            write_status_throttled(args.task_id, task)
            attempt = 0
            done = False
            while attempt <= args.retry and not done:
                attempt += 1
                try:
                    bars = provider.fetch_kline(code, start_date, end_date, args.bar_type)
                    rows = write_stock_csv(out_dir, code, bars, code_name_map.get(code, code))
                    task.processed += 1
                    if rows == 0:
                        task.skip += 1
                        reason = no_data_reason(
                            code, listed_on_end, start_date, end_date, args.bar_type
                        )
                        task.noDataCount += 1
                        if len(task.noDataDetails) < NO_DATA_DETAIL_CAP:
                            task.noDataDetails.append({"code": code, "reason": reason})
                        write_log(f"{code} no data: {reason}")
                    else:
                        task.ok += 1
                        write_log(f"{code} OK {rows} rows")
                    done = True
                except Exception as exc:
                    if attempt > args.retry:
                        task.processed += 1
                        task.fail += 1
                        reason = str(exc).strip() or repr(exc)
                        fail_reasons[reason] = fail_reasons.get(reason, 0) + 1
                        write_log(f"{code} failed {exc}")
                        done = True
                    else:
                        task.message = f"Retrying {code} ({attempt}/{args.retry})"
                        write_status_throttled(args.task_id, task)
                        write_log(f"{code} retry {attempt}/{args.retry}: {exc}")
                        time.sleep(args.delay)
            task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
            task.message = f"Completed {code} ({task.processed}/{task.total})"
            write_status_throttled(args.task_id, task)
            time.sleep(args.delay)

        task.running = False
        task.finished = True
        task.failReason = summarize_fail_reasons(fail_reasons)
        task.message = format_task_done_message(task)
        task.percent = 100.0
        write_status(args.task_id, task)
        write_log(f"[Task end] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} {task.message}")
        write_log("=" * 72)
        return 0
    except Exception as exc:
        task.running = False
        task.failed = True
        task.failReason = str(exc).strip() or repr(exc)
        task.message = f"Task failed: {exc}"
        task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
        write_status(args.task_id, task)
        write_log(f"[Task failed] {exc}")
        write_log("=" * 72)
        return 1
    finally:
        if session_open:
            try:
                provider.end_session()
            except Exception:
                pass


if __name__ == "__main__":
    raise SystemExit(run())
