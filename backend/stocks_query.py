from __future__ import annotations

import argparse
import json
from typing import Any

from provider_registry import get_provider
from task_worker import in_category, normalize_code


def parse_args(args: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AShareKit stocks query")
    parser.add_argument("--provider", default="baostock")
    parser.add_argument("--category", default="all", help="all/mainboard/chinext/star")
    parser.add_argument("--query", default="", help="match stock name or code (supports 600519 / sh.600519, etc.)")
    parser.add_argument("--page", type=int, default=1)
    parser.add_argument("--pageSize", type=int, default=20)
    return parser.parse_args(args)


def run(raw_args: list[str] | None = None) -> int:
    args = parse_args(raw_args)
    try:
        provider = get_provider(args.provider)
        ok, status = provider.health_check()
        if not ok:
            raise RuntimeError(f"Data source unavailable: {status}")

        stocks: list[dict[str, Any]] = provider.list_codes_with_name()
        stocks = [s for s in stocks if in_category(str(s.get("code", "")), args.category)]

        q = (args.query or "").strip()
        if q:
            q_lower = q.lower()
            q_norm = normalize_code(q)
            keep: list[dict[str, Any]] = []
            for s in stocks:
                code = str(s.get("code", "")).lower()
                name = str(s.get("name", "")).lower()
                if q_lower in code or q_lower in name:
                    keep.append(s)
                    continue
                if q_norm and code.startswith(q_norm.lower()):
                    keep.append(s)
            stocks = keep

        stocks.sort(key=lambda x: str(x.get("code", "")))

        total = len(stocks)
        page = max(int(args.page or 1), 1)
        page_size = max(int(args.pageSize or 20), 1)
        start = (page - 1) * page_size
        end = start + page_size
        items = stocks[start:end]

        print(
            json.dumps(
                {"ok": True, "total": total, "items": items},
                ensure_ascii=False,
            )
        )
        return 0
    except Exception as exc:
        print(json.dumps({"ok": False, "message": str(exc)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(run())

