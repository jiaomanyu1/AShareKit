from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable

from core.models import CSV_FIELDS, CanonicalBar


def build_code_name_map(
    provider,
    trade_date: str | None = None,
    codes: Iterable[str] | None = None,
) -> dict[str, str]:
    """一次性拉取代码-名称映射；若传入 codes 则只保留待下载股票的条目。"""
    wanted = {c for c in codes} if codes is not None else None
    stocks = provider.list_codes_with_name(trade_date)
    result: dict[str, str] = {}
    for s in stocks:
        code = str(s["code"])
        if wanted is not None and code not in wanted:
            continue
        result[code] = str(s.get("name") or code)
    if wanted is not None:
        for code in wanted:
            result.setdefault(code, code)
    return result


def code_to_filename(code: str) -> str:
    return code.replace(".", "_") + ".csv"


def write_stock_csv(
    out_dir: Path,
    code: str,
    bars: Iterable[CanonicalBar],
    stock_name: str = "",
) -> int:
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / code_to_filename(code)
    bar_iter = iter(bars)
    first_bar = next(bar_iter, None)
    if first_bar is None:
        return 0

    resolved_name = stock_name or code
    tmp = out_path.with_suffix(".csv.tmp")
    tmp.unlink(missing_ok=True)
    try:
        with tmp.open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f, lineterminator="\r\n")
            writer.writerow(CSV_FIELDS)
            writer.writerow(first_bar.to_csv_row(resolved_name))
            count = 1
            for bar in bar_iter:
                writer.writerow(bar.to_csv_row(resolved_name))
                count += 1
        tmp.replace(out_path)
    except Exception:
        tmp.unlink(missing_ok=True)
        raise
    return count
