from __future__ import annotations

import argparse
import json
import time
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

from core.csv_writer import build_code_name_map, write_stock_csv
from provider_registry import get_provider

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
TMP_DIR = DATA_DIR / "tmp"
OUT_DIR = DATA_DIR / "daily" / "nofq"
LOG_DIR = DATA_DIR / "logs"
RUNTIME_LOG = LOG_DIR / "runtime.log"
PREV_LOG = LOG_DIR / "runtime.prev.log"


BAR_TYPE_LABELS = {
    "daily": "日线",
    "5m": "5分钟",
    "15m": "15分钟",
    "30m": "30分钟",
    "60m": "60分钟",
}

PROVIDER_LABELS = {
    "baostock": "BaoStock（免费）",
    "akshare": "AKShare（免费）",
}

CATEGORY_LABELS = {
    "all": "全部A股",
    "mainboard": "沪深主板",
    "chinext": "创业板",
    "star": "科创板",
    "custom": "自定义列表（单股/自选股）",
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
    failReason: str = ""


def no_data_reason(
    code: str,
    listed_on_end: set[str],
    start_date: str,
    end_date: str,
    bar_type: str,
) -> str:
    bar_label = BAR_TYPE_LABELS.get(bar_type, bar_type)
    if code not in listed_on_end:
        return "该证券在结束日期未上市或已退市，数据源无行情"
    if start_date == end_date:
        return f"{start_date} 无{bar_label}数据（可能停牌或非交易日）"
    return f"{start_date}~{end_date} 无{bar_label}数据（可能停牌或该区间无交易）"


def summarize_fail_reasons(fail_reasons: dict[str, int]) -> str:
    if not fail_reasons:
        return ""
    return max(fail_reasons.items(), key=lambda item: item[1])[0]


def format_task_done_message(task: TaskStatus) -> str:
    if task.noDataDetails:
        parts = [f"{d['code']}（{d['reason']}）" for d in task.noDataDetails[:5]]
        summary = "；".join(parts)
        if len(task.noDataDetails) > 5:
            summary += f" 等{len(task.noDataDetails)}只"
        return f"任务完成：成功 {task.ok}，无数据 {task.skip} 只：{summary}，失败 {task.fail}"
    return f"任务完成：成功 {task.ok}，跳过 {task.skip}，失败 {task.fail}"


def parse_args(args: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AShareKit task worker")
    parser.add_argument("--task-id", required=True)
    parser.add_argument("--provider", default="baostock")
    parser.add_argument("--category", default="all")
    parser.add_argument("--custom-codes", default="")
    parser.add_argument("--latest", action="store_true")
    parser.add_argument("--start", default="")
    parser.add_argument("--end", default="")
    # limit=0 表示不限制（下载数量由分类结果的数量决定）
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--retry", type=int, default=2)
    parser.add_argument("--delay", type=float, default=0.2)
    parser.add_argument("--out-dir", default="")
    parser.add_argument("--bar-type", default="daily", choices=["daily", "5m", "15m", "30m", "60m"])
    parser.add_argument("--ui-meta", default="", help="界面下发的任务元数据 JSON 文件路径")
    parser.add_argument("--tmp-dir", default="", help="临时目录（状态/控制文件位置）")
    return parser.parse_args(args)


def write_status(task_id: str, status: TaskStatus) -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    (TMP_DIR / f"{task_id}.status.json").write_text(
        json.dumps(asdict(status), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def read_control(task_id: str) -> dict:
    ctrl = TMP_DIR / f"{task_id}.control.json"
    if not ctrl.exists():
        return {"command": "run"}
    try:
        return json.loads(ctrl.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {"command": "run"}


def normalize_code(code: str) -> str:
    text = code.strip().lower().replace("_", ".")
    if not text:
        return ""
    if "." in text:
        return text
    if text.startswith("6"):
        return f"sh.{text}"
    if text.startswith("0") or text.startswith("3"):
        return f"sz.{text}"
    if text.startswith("8") or text.startswith("4"):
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


def rotate_logs() -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    if RUNTIME_LOG.exists():
        content = RUNTIME_LOG.read_text(encoding="utf-8").strip()
        if content:
            PREV_LOG.write_text(content, encoding="utf-8")
    RUNTIME_LOG.write_text("", encoding="utf-8")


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
        return "（无）"
    shown = codes[:max_show]
    text = "、".join(shown)
    if len(codes) > max_show:
        text += f" … 共 {len(codes)} 只"
    return text


def _describe_scope(args: argparse.Namespace, ui_meta: dict) -> str:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    scope = str(log_ctx.get("downloadScope", ""))
    if scope == "single":
        stock = log_ctx.get("singleStock") if isinstance(log_ctx.get("singleStock"), dict) else {}
        code = str(stock.get("code", "")).strip()
        name = str(stock.get("name", "")).strip()
        if code and name and name != code:
            return f"单只股票 {code}（{name}）"
        return f"单只股票 {code or '未指定'}"
    if scope == "group":
        label = str(log_ctx.get("categoryLabel", "")).strip()
        if label:
            return f"按分类/自选股：{label}"
    return CATEGORY_LABELS.get(args.category, args.category)


def _describe_date_range(args: argparse.Namespace, ui_meta: dict) -> str:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    date_mode = str(log_ctx.get("dateMode", ""))
    end_date = args.end or date.today().isoformat()
    start_date = args.start or (date.today() - timedelta(days=365)).isoformat()
    if args.latest:
        return f"仅当日最新（{end_date}）"
    mode_hint = "单日" if date_mode == "single" else ("区间" if date_mode == "range" else "")
    if start_date == end_date:
        return f"{start_date}{f'（{mode_hint}）' if mode_hint else ''}"
    return f"{start_date} ~ {end_date}{f'（{mode_hint}）' if mode_hint else ''}"


def format_task_start_lines(args: argparse.Namespace, ui_meta: dict) -> list[str]:
    log_ctx = ui_meta.get("logContext") if isinstance(ui_meta.get("logContext"), dict) else {}
    provider_label = str(log_ctx.get("providerLabel") or PROVIDER_LABELS.get(args.provider, args.provider))
    bar_label = str(log_ctx.get("barTypeLabel") or BAR_TYPE_LABELS.get(args.bar_type, args.bar_type))
    scope_desc = _describe_scope(args, ui_meta)
    date_desc = _describe_date_range(args, ui_meta)
    out_dir = str(ui_meta.get("outDir") or args.out_dir or OUT_DIR)
    group_name = str(ui_meta.get("groupName", "")).strip()
    stock_count = ui_meta.get("stockCount")
    custom_codes = [
        normalize_code(c)
        for c in str(args.custom_codes or "").split(",")
        if normalize_code(c)
    ]
    if not custom_codes and isinstance(ui_meta.get("customCodes"), list):
        custom_codes = [normalize_code(str(c)) for c in ui_meta["customCodes"] if normalize_code(str(c))]

    lines = [
        "=" * 72,
        f"[任务开始] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}  task_id={args.task_id}",
        "[当前任务目标]",
        f"  下载内容：{bar_label} K 线行情数据",
        f"  下载范围：{scope_desc}",
        f"  日期范围：{date_desc}",
        f"  数据源：{provider_label}（{args.provider}）",
        f"  输出目录：{out_dir}",
    ]
    if group_name:
        lines.append(f"  输出文件夹分组名：{group_name}")
    if stock_count is not None:
        lines.append(f"  预计下载数量：{stock_count} 只")
    if args.category == "custom" or custom_codes:
        lines.append(f"  指定股票列表：{_format_codes_preview(custom_codes)}")
    wl = log_ctx.get("watchlistGroup")
    if isinstance(wl, dict) and wl.get("name"):
        wl_codes = wl.get("codes") if isinstance(wl.get("codes"), list) else []
        lines.append(f"  自选股分组：{wl.get('name')}（id={wl.get('id', '')}）")
        lines.append(f"  自选股代码：{_format_codes_preview([str(c) for c in wl_codes])}")

    lines.extend(
        [
            "[用户界面配置]",
            f"  下载范围模式：{'单只股票' if log_ctx.get('downloadScope') == 'single' else '按分类/自选股' if log_ctx.get('downloadScope') == 'group' else '（未上报）'}",
            f"  日期选择模式：{'单日' if log_ctx.get('dateMode') == 'single' else '起止区间' if log_ctx.get('dateMode') == 'range' else '（未上报）'}",
            f"  界面分类显示：{log_ctx.get('categoryLabel', '（未上报）')}（value={log_ctx.get('categoryValue', args.category)}）",
            f"  K 线类型：{bar_label}（{args.bar_type}）",
            f"  数据根目录：{log_ctx.get('dataDir', '（未上报）')}",
            f"  下载完成后自动打开文件夹：{'是' if log_ctx.get('autoOpenFolder') else '否'}",
            "[后台任务参数]",
            f"  category={args.category}  limit={args.limit or '不限制'}  retry={args.retry}  delay={args.delay}s",
            f"  latest_only={args.latest}  custom_codes_count={len(custom_codes)}",
            "-" * 72,
        ]
    )
    return lines


def log_task_start(args: argparse.Namespace, ui_meta: dict | None = None) -> None:
    rotate_logs()
    meta = ui_meta or {}
    for line in format_task_start_lines(args, meta):
        write_log(line)


def check_control_and_update(task: TaskStatus, task_id: str) -> tuple[bool, str]:
    """检查控制命令并更新任务状态，返回 (是否停止, 命令)"""
    ctrl = read_control(task_id)
    cmd = str(ctrl.get("command", "run"))
    if cmd == "stop":
        task.running = False
        task.message = "任务已停止"
        task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
        write_status(task_id, task)
        return True, cmd
    if cmd == "pause":
        task.paused = True
        task.message = f"任务已暂停（已完成 {task.processed}/{task.total}）"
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
    ui_meta = load_ui_meta(args.ui_meta)
    log_task_start(args, ui_meta)
    out_dir = Path(args.out_dir).expanduser() if args.out_dir else OUT_DIR

    task = TaskStatus(
        task_id=args.task_id,
        running=True,
        paused=False,
        message="正在启动任务…",
        processed=0,
        total=0,
        ok=0,
        skip=0,
        fail=0,
        percent=0.0,
        outDir=str(out_dir),
    )
    write_status(args.task_id, task)

    try:
        provider = get_provider(args.provider)

        # 自定义代码模式：代码来自本机缓存，跳过联网健康检查/上市列表查询
        custom_codes = [
            normalize_code(c)
            for c in args.custom_codes.split(",")
            if normalize_code(c)
        ]
        listed_on_end: set[str] = set()
        if args.category == "custom":
            codes = custom_codes
            listed_on_end = set(codes)
            task.total = len(codes)
            task.message = f"已加载自选股 {len(codes)} 只，准备下载…"
            write_status(args.task_id, task)
        else:
            task.message = "正在检查数据源连接…"
            write_status(args.task_id, task)
            ok, health_msg = provider.health_check()
            if not ok:
                raise RuntimeError(f"数据源不可用: {health_msg}")
            should_stop, _ = check_control_and_update(task, args.task_id)
            if should_stop:
                return 0

        end_date = args.end or date.today().isoformat()
        start_date = args.start or (date.today() - timedelta(days=365)).isoformat()
        if args.latest:
            start_date = end_date

        if args.category != "custom":
            task.message = "正在加载股票列表，请稍候…"
            write_status(args.task_id, task)
            should_stop, _ = check_control_and_update(task, args.task_id)
            if should_stop:
                return 0
            all_codes = provider.list_codes(end_date)
            listed_on_end = set(all_codes)
            codes = [c for c in all_codes if in_category(c, args.category)]
        if args.limit and args.limit > 0:
            codes = codes[: args.limit]

        if args.category == "custom" and not codes:
            raise RuntimeError("自选股列表为空或代码无效，请先添加正确的股票代码")

        task.total = len(codes)
        task.message = f"任务初始化完成，共 {len(codes)} 只股票"
        write_status(args.task_id, task)
        write_log(f"[任务就绪] 实际待下载 {len(codes)} 只，分类={args.category}")
        # 检查控制命令
        should_stop, _ = check_control_and_update(task, args.task_id)
        if should_stop:
            return 0

        code_name_map = build_code_name_map(provider, end_date, codes)

        fail_reasons: dict[str, int] = {}
        for idx, code in enumerate(codes, start=1):
            while True:
                should_stop, cmd = check_control_and_update(task, args.task_id)
                if should_stop:
                    return 0
                if cmd == "pause":
                    continue
                break

            task.message = f"正在下载 {code}（第 {idx}/{len(codes)} 只）"
            task.percent = round(((idx - 1) / max(task.total, 1)) * 100, 2)
            write_status(args.task_id, task)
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
                        task.noDataDetails.append({"code": code, "reason": reason})
                        write_log(f"{code} 无数据：{reason}")
                    else:
                        task.ok += 1
                        write_log(f"{code} 成功 {rows} 行")
                    done = True
                except Exception as exc:
                    if attempt > args.retry:
                        task.processed += 1
                        task.fail += 1
                        reason = str(exc).strip() or repr(exc)
                        fail_reasons[reason] = fail_reasons.get(reason, 0) + 1
                        write_log(f"{code} 失败 {exc}")
                        done = True
                    else:
                        task.message = f"正在重试 {code}（{attempt}/{args.retry}）"
                        write_status(args.task_id, task)
                        write_log(f"{code} 重试 {attempt}/{args.retry}: {exc}")
                        time.sleep(args.delay)
            task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
            task.message = f"已完成 {code}（{task.processed}/{task.total}）"
            write_status(args.task_id, task)
            time.sleep(args.delay)

        task.running = False
        task.failReason = summarize_fail_reasons(fail_reasons)
        task.message = format_task_done_message(task)
        task.percent = 100.0
        write_status(args.task_id, task)
        write_log(f"[任务结束] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} {task.message}")
        write_log("=" * 72)
        return 0
    except Exception as exc:
        task.running = False
        task.failReason = str(exc).strip() or repr(exc)
        task.message = f"任务失败: {exc}"
        task.percent = round((task.processed / max(task.total, 1)) * 100, 2)
        write_status(args.task_id, task)
        write_log(f"[任务失败] {exc}")
        write_log("=" * 72)
        return 1


if __name__ == "__main__":
    raise SystemExit(run())
