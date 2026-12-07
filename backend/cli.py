from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta
from pathlib import Path

from core.csv_writer import build_code_name_map, write_stock_csv
from provider_registry import get_provider

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "data" / "daily" / "nofq"
LOG_DIR = ROOT / "data" / "logs"
RUNTIME_LOG = LOG_DIR / "runtime.log"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AShareKit backend downloader")
    parser.add_argument("--provider", default="sina", help="data source: sina or baostock")
    parser.add_argument("--latest", action="store_true", help="download the latest data for today")
    parser.add_argument("--start", default="", help="start date YYYY-MM-DD")
    parser.add_argument("--end", default="", help="end date YYYY-MM-DD")
    # limit=0 means unlimited (count determined by category result)
    parser.add_argument("--limit", type=int, default=0, help="max stocks in one run, 0=unlimited")
    return parser.parse_args()


def log_line(text: str) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    with RUNTIME_LOG.open("a", encoding="utf-8") as f:
        f.write(text + "\n")


def start_cli_log() -> None:
    """Keep a separate log for every CLI download."""
    global RUNTIME_LOG
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    base = f"download_{stamp}_cli"
    path = LOG_DIR / f"{base}.log"
    suffix = 2
    while path.exists():
        path = LOG_DIR / f"{base}_{suffix}.log"
        suffix += 1
    path.write_text("", encoding="utf-8")
    RUNTIME_LOG = path


def main() -> int:
    args = parse_args()
    start_cli_log()
    log_line(f"[Task start] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} CLI download provider={args.provider}")
    provider = get_provider(args.provider)
    ok, status = provider.health_check()
    if not ok:
        raise RuntimeError(f"Data source unavailable: {status}")

    provider.begin_session()
    try:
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
                    log_line(f"[{idx}/{len(codes)}] {code} no data")
                else:
                    ok_count += 1
                    log_line(f"[{idx}/{len(codes)}] {code} completed {rows} rows")
            except Exception as exc:
                fail_count += 1
                log_line(f"[{idx}/{len(codes)}] {code} failed {exc}")

        summary = (
            f"Download completed provider={provider.provider_name} start={start_date} end={end_date} "
            f"ok={ok_count} skip={skip_count} fail={fail_count} out={OUT_DIR}"
        )
        print(summary)
        log_line(f"[Task end] {summary}")
        return 0
    finally:
        provider.end_session()


if __name__ == "__main__":
    raise SystemExit(main())
