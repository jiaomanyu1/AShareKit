from __future__ import annotations

import threading
from typing import Iterable

import baostock as bs

from core.models import CanonicalBar
from providers.base import IDataProvider

FIELDS_DAILY = "date,code,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg"
FIELDS_MINUTE = "date,time,code,open,high,low,close,volume,amount,adjustflag"
MINUTE_BAR_TYPES = frozenset({"5m", "15m", "30m", "60m"})
_BS_LOCK = threading.RLock()


def _format_minute_datetime(date: str, time: str) -> str:
    """BaoStock 分钟 time 形如 20260603093500000，拼成可读时间戳。"""
    if len(time) >= 14:
        return f"{date} {time[8:10]}:{time[10:12]}:{time[12:14]}"
    return f"{date} {time}" if time else date


class BaoStockProvider(IDataProvider):
    provider_name = "baostock"

    def __init__(self) -> None:
        self._session_open = False

    def begin_session(self) -> None:
        with _BS_LOCK:
            if self._session_open:
                return
            prev = self._set_timeout(30)
            try:
                lg = bs.login()
                if lg.error_code != "0":
                    raise RuntimeError(f"BaoStock login failed: {lg.error_msg}")
                self._session_open = True
            finally:
                self._restore_timeout(prev)

    def end_session(self) -> None:
        with _BS_LOCK:
            if not self._session_open:
                return
            try:
                bs.logout()
            finally:
                self._session_open = False

    def _set_timeout(self, seconds: int = 10) -> int | None:
        import socket
        prev = socket.getdefaulttimeout()
        socket.setdefaulttimeout(seconds)
        return prev

    def _restore_timeout(self, prev: int | None) -> None:
        import socket
        socket.setdefaulttimeout(prev)

    def health_check(self) -> tuple[bool, str]:
        with _BS_LOCK:
            if self._session_open:
                return True, "Available"
            prev = self._set_timeout(10)
            try:
                lg = bs.login()
                ok = lg.error_code == "0"
                return (ok, "Available") if ok else (False, f"Login failed: {lg.error_msg}")
            except Exception as e:
                return False, str(e)
            finally:
                try:
                    bs.logout()
                finally:
                    self._restore_timeout(prev)

    def list_codes(self, trade_date: str | None = None) -> list[str]:
        with _BS_LOCK:
            opened_here = not self._session_open
            prev = self._set_timeout(15)
            try:
                if opened_here:
                    lg = bs.login()
                    if lg.error_code != "0":
                        raise RuntimeError(f"BaoStock login failed: {lg.error_msg}")
                    self._session_open = True
                day = trade_date or self.latest_trade_date()
                rs = bs.query_all_stock(day=day)
                rows: list[str] = []
                while rs.error_code == "0" and rs.next():
                    code = rs.get_row_data()[0]
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3"):
                        rows.append(code)
                return sorted(set(rows))
            finally:
                if opened_here:
                    try:
                        bs.logout()
                    finally:
                        self._session_open = False
                self._restore_timeout(prev)

    def list_codes_with_name(self, trade_date: str | None = None) -> list[dict]:
        with _BS_LOCK:
            opened_here = not self._session_open
            prev = self._set_timeout(15)
            try:
                if opened_here:
                    lg = bs.login()
                    if lg.error_code != "0":
                        raise RuntimeError(f"BaoStock login failed: {lg.error_msg}")
                    self._session_open = True
                by_code: dict[str, str] = {}
                rs_basic = bs.query_stock_basic()
                while rs_basic.error_code == "0" and rs_basic.next():
                    row = rs_basic.get_row_data()
                    code = str(row[0]).strip() if len(row) > 0 else ""
                    name = str(row[1]).strip() if len(row) > 1 else ""
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3") or code.startswith("bj."):
                        if code and code not in by_code:
                            by_code[code] = name or code
                day = trade_date or self.latest_trade_date()
                rs_all = bs.query_all_stock(day=day)
                while rs_all.error_code == "0" and rs_all.next():
                    row = rs_all.get_row_data()
                    code = str(row[0]).strip() if len(row) > 0 else ""
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3") or code.startswith("bj."):
                        if code and code not in by_code:
                            by_code[code] = code
                return [{"code": c, "name": n} for c, n in sorted(by_code.items(), key=lambda x: x[0])]
            finally:
                if opened_here:
                    try:
                        bs.logout()
                    finally:
                        self._session_open = False
                self._restore_timeout(prev)

    def fetch_kline(
        self, code: str, start_date: str, end_date: str, bar_type: str = "daily"
    ) -> Iterable[CanonicalBar]:
        freq_map = {"daily": "d", "5m": "5", "15m": "15", "30m": "30", "60m": "60"}
        frequency = freq_map.get(bar_type)
        if not frequency:
            raise RuntimeError(f"Unsupported BaoStock bar type: {bar_type}")

        is_minute = bar_type in MINUTE_BAR_TYPES
        fields = FIELDS_MINUTE if is_minute else FIELDS_DAILY

        with _BS_LOCK:
            opened_here = not self._session_open
            prev = self._set_timeout(30)
            try:
                if opened_here:
                    lg = bs.login()
                    if lg.error_code != "0":
                        raise RuntimeError(f"BaoStock login failed: {lg.error_msg}")
                    self._session_open = True
                rs = bs.query_history_k_data_plus(
                    code, fields,
                    start_date=start_date, end_date=end_date,
                    frequency=frequency, adjustflag="3",
                )
                if rs.error_code != "0":
                    raise RuntimeError(f"{code} fetch failed: {rs.error_msg}")

                bars: list[CanonicalBar] = []
                while rs.error_code == "0" and rs.next():
                    row = rs.get_row_data()
                    if is_minute:
                        bars.append(CanonicalBar(
                            date=_format_minute_datetime(row[0], row[1]),
                            code=row[2], open=row[3], high=row[4], low=row[5], close=row[6],
                            preclose="", volume=row[7], amount=row[8], adjustflag=row[9],
                        ))
                    else:
                        bars.append(CanonicalBar(
                            date=row[0], code=row[1], open=row[2], high=row[3], low=row[4], close=row[5],
                            preclose=row[6], volume=row[7], amount=row[8], adjustflag=row[9],
                            turn=row[10], tradestatus=row[11], pctChg=row[12],
                        ))
                return bars
            finally:
                if opened_here:
                    try:
                        bs.logout()
                    finally:
                        self._session_open = False
                self._restore_timeout(prev)

    def fetch_daily(self, code: str, start_date: str, end_date: str) -> Iterable[CanonicalBar]:
        return self.fetch_kline(code, start_date, end_date, "daily")
