from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path

from core.csv_writer import build_code_name_map, write_stock_csv
from provider_registry import get_provider

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "data" / "daily" / "nofq"
LOG_DIR = ROOT / "data" / "logs"
RUNTIME_LOG = LOG_DIR / "runtime.log"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AShareKit backend downloader")
    parser.add_argument("--provider", default="baostock", help="数据源: baostock/akshare")
    parser.add_argument("--latest", action="store_true", help="下载当日最新数据")
    parser.add_argument("--start", default="", help="起始日期 YYYY-MM-DD")
    parser.add_argument("--end", default="", help="结束日期 YYYY-MM-DD")
    # limit=0 表示不限制（下载数量由分类结果的数量决定）
    parser.add_argument("--limit", type=int, default=0, help="单次股票数上限，0=不限制")
    return parser.parse_args()


def log_line(text: str) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    with RUNTIME_LOG.open("a", encoding="utf-8") as f:
        f.write(text + "\n")


def main() -> int:
    args = parse_args()
    provider = get_provider(args.provider)
    ok, status = provider.health_check()
    if not ok:
        raise RuntimeError(f"数据源不可用: {status}")

    end_date = args.end or date.today().isoformat()
    start_date = args.start or (date.today() - timedelta(days=365)).isoformat()
    if args.latest:
        start_date = end_date

    codes = provider.list_codes(end_date)
    if args.limit and args.limit > 0:
        codes = codes[: args.limit]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    code_name_map = build_code_name_map(provider, end_date, codes)

    ok_count = 0
    skip_count = 0
    fail_count = 0

    for idx, code in enumerate(codes, start=1):
        try:
            bars = provider.fetch_daily(code, start_date, end_date)
            rows = write_stock_csv(OUT_DIR, code, bars, code_name_map.get(code, code))
            if rows == 0:
                skip_count += 1
                log_line(f"[{idx}/{len(codes)}] {code} 无数据")
            else:
                ok_count += 1
                log_line(f"[{idx}/{len(codes)}] {code} 完成 {rows} 行")
        except Exception as exc:
            fail_count += 1
            log_line(f"[{idx}/{len(codes)}] {code} 失败 {exc}")

    summary = (
        f"下载完成 provider={provider.provider_name} start={start_date} end={end_date} "
        f"ok={ok_count} skip={skip_count} fail={fail_count} out={OUT_DIR}"
    )
    print(summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
