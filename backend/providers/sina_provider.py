from __future__ import annotations

import json
import math
import re
import threading
import time
from typing import Iterable

import requests

from core.models import CanonicalBar
from providers.base import IDataProvider, ProviderBlockedError

KLINE_URL = (
    "https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/"
    "CN_MarketData.getKLineData"
)
STOCK_LIST_URL = (
    "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/"
    "Market_Center.getHQNodeData"
)
STOCK_COUNT_URL = (
    "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/"
    "Market_Center.getHQNodeStockCount"
)
DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
    ),
    "Referer": "https://finance.sina.com.cn/",
    "Accept": "application/json,text/plain,*/*",
}
SYMBOL_RE = re.compile(r"^(sh|sz|bj)(\d{6})$", re.IGNORECASE)
SINA_MIN_REQUEST_INTERVAL_SECONDS = 0.3
SINA_BLOCK_STATUS_CODES = frozenset({403, 429})
SINA_BLOCK_MARKERS = (
    "访问过于频繁",
    "请求过于频繁",
    "too many requests",
    "rate limit",
    "forbidden",
    "blocked",
)
SINA_RULES = (
    "Sina Finance is an independent data source. BaoStock's 50,000/day and "
    "12-hour blacklist rules do not apply to it. AShareKit serializes Sina "
    "requests and enforces a minimum interval. If Sina returns 403, 429, or "
    "an access-frequency message, stop the task and retry later or switch to BaoStock."
)
_SINA_REQUEST_LOCK = threading.Lock()
_sina_last_request_at = 0.0


def _normalize_symbol(value: str) -> str:
    text = str(value or "").strip().lower().replace(".", "").replace("_", "")
    match = SYMBOL_RE.fullmatch(text)
    if match:
        return f"{match.group(1)}.{match.group(2)}"
    if text.isdigit() and len(text) == 6:
        if text.startswith("6"):
            return f"sh.{text}"
        if text.startswith(("0", "3")):
            return f"sz.{text}"
        if text.startswith(("4", "8", "9")):
            return f"bj.{text}"
    return ""


def _sina_symbol(code: str) -> str:
    normalized = _normalize_symbol(code)
    if not normalized:
        raise ValueError(f"Unsupported stock code for Sina: {code}")
    return normalized.replace(".", "")


def _format_percent(close: float, previous_close: float | None) -> str:
    if previous_close is None or previous_close <= 0:
        return ""
    return f"{(close - previous_close) / previous_close * 100:.4f}"


def _is_sina_block_response(status_code: int, text: str) -> bool:
    lowered = str(text or "").lower()
    return status_code in SINA_BLOCK_STATUS_CODES or any(
        marker in lowered for marker in SINA_BLOCK_MARKERS
    )


def _wait_for_sina_request_slot() -> None:
    global _sina_last_request_at
    now = time.monotonic()
    remaining = SINA_MIN_REQUEST_INTERVAL_SECONDS - (now - _sina_last_request_at)
    if remaining > 0:
        time.sleep(remaining)
    _sina_last_request_at = time.monotonic()


class SinaProvider(IDataProvider):
    provider_name = "sina"

    def __init__(self) -> None:
        self._session: requests.Session | None = None

    def _get_session(self) -> requests.Session:
        if self._session is None:
            session = requests.Session()
            session.headers.update(DEFAULT_HEADERS)
            self._session = session
        return self._session

    def begin_session(self) -> None:
        self._get_session()

    def end_session(self) -> None:
        if self._session is not None:
            self._session.close()
            self._session = None

    def _get_json(self, url: str, params: dict, timeout: float = 20.0):
        global _sina_last_request_at
        with _SINA_REQUEST_LOCK:
            _wait_for_sina_request_slot()
            try:
                response = self._get_session().get(url, params=params, timeout=timeout)
            except requests.RequestException as exc:
                raise RuntimeError(f"Sina request failed: {exc}") from exc
            finally:
                _sina_last_request_at = time.monotonic()

        status_code = int(response.status_code)
        response_text = response.text or ""
        if _is_sina_block_response(status_code, response_text):
            detail = response_text.strip().replace("\n", " ")[:240]
            raise ProviderBlockedError(
                f"Sina Finance returned a rate-limit or anti-bot response "
                f"(HTTP {status_code}). {SINA_RULES}"
                + (f" Response: {detail}" if detail else "")
            )
        if status_code >= 400:
            raise RuntimeError(
                f"Sina request failed with HTTP {status_code}: "
                f"{response_text.strip()[:240]}"
            )
        try:
            return json.loads(response_text)
        except json.JSONDecodeError as exc:
            raise RuntimeError(
                f"Sina returned invalid JSON (HTTP {status_code})"
            ) from exc

    def _get_kline_rows(self, code: str, data_length: int = 10000) -> list[dict]:
        rows = self._get_json(
            KLINE_URL,
            {
                "symbol": _sina_symbol(code),
                "scale": "240",
                "ma": "no",
                "datalen": str(data_length),
            },
            timeout=25.0,
        )
        if not isinstance(rows, list) or not rows:
            raise RuntimeError(f"Sina returned no daily data for {code}")
        return [row for row in rows if isinstance(row, dict)]

    def health_check(self) -> tuple[bool, str]:
        try:
            rows = self._get_kline_rows("sh.600000", data_length=2)
            if rows:
                return True, "Available"
            return False, "No daily data returned"
        except Exception as exc:
            return False, str(exc).strip() or repr(exc)

    def list_codes(self, trade_date: str | None = None) -> list[str]:
        return [row["code"] for row in self.list_codes_with_name(trade_date)]

    def list_codes_with_name(self, trade_date: str | None = None) -> list[dict]:
        count_data = self._get_json(
            STOCK_COUNT_URL,
            {"node": "hs_a"},
            timeout=15.0,
        )
        try:
            total = int(count_data)
        except (TypeError, ValueError) as exc:
            raise RuntimeError("Sina stock list count was invalid") from exc
        if total <= 0:
            raise RuntimeError("Sina stock list is empty")

        by_code: dict[str, str] = {}
        page_size = 100
        page_count = max(1, math.ceil(total / page_size))
        for page in range(1, page_count + 1):
            rows = self._get_json(
                STOCK_LIST_URL,
                {
                    "page": page,
                    "num": page_size,
                    "sort": "symbol",
                    "asc": 1,
                    "node": "hs_a",
                    "symbol": "",
                    "_s_r_a": "page",
                },
                timeout=20.0,
            )
            if not isinstance(rows, list):
                raise RuntimeError(f"Sina stock list page {page} was invalid")
            if not rows:
                break
            for row in rows:
                if not isinstance(row, dict):
                    continue
                symbol = _normalize_symbol(str(row.get("symbol") or row.get("code") or ""))
                if not symbol:
                    continue
                name = str(row.get("name") or symbol).strip()
                by_code.setdefault(symbol, name)

        return [
            {"code": code, "name": name}
            for code, name in sorted(by_code.items(), key=lambda item: item[0])
        ]

    def fetch_daily(self, code: str, start_date: str, end_date: str) -> Iterable[CanonicalBar]:
        normalized_code = _normalize_symbol(code)
        if not normalized_code:
            raise ValueError(f"Unsupported stock code for Sina: {code}")
        start = str(start_date or "").strip()
        end = str(end_date or "").strip()
        if start and end and start > end:
            start, end = end, start

        rows = self._get_kline_rows(normalized_code)
        bars: list[CanonicalBar] = []
        previous_close: float | None = None
        previous_close_text = ""
        for row in rows:
            day = str(row.get("day") or "").strip()
            if not day:
                continue
            close_text = str(row.get("close") or "").strip()
            try:
                close = float(close_text)
            except ValueError:
                close = 0.0

            if (not start or day >= start) and (not end or day <= end):
                bars.append(
                    CanonicalBar(
                        date=day,
                        code=normalized_code,
                        open=str(row.get("open") or "").strip(),
                        high=str(row.get("high") or "").strip(),
                        low=str(row.get("low") or "").strip(),
                        close=close_text,
                        preclose=previous_close_text,
                        volume=str(row.get("volume") or "").strip(),
                        amount="",
                        adjustflag="3",
                        turn="",
                        tradestatus="1",
                        pctChg=_format_percent(close, previous_close),
                    )
                )
            previous_close = close if close > 0 else previous_close
            previous_close_text = close_text
        return bars

    def fetch_kline(
        self, code: str, start_date: str, end_date: str, bar_type: str = "daily"
    ) -> Iterable[CanonicalBar]:
        if bar_type != "daily":
            raise RuntimeError("Sina provider currently supports daily bars only")
        return self.fetch_daily(code, start_date, end_date)
