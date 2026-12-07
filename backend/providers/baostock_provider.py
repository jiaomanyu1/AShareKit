from __future__ import annotations

import threading
from typing import Iterable

import baostock as bs
from baostock.common.contants import BAOSTOCK_PER_PAGE_COUNT

from core.models import CanonicalBar
from providers.base import IDataProvider, ProviderBlockedError
from providers.baostock_guard import BaoStockGuard

FIELDS_DAILY = "date,code,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg"
FIELDS_MINUTE = "date,time,code,open,high,low,close,volume,amount,adjustflag"
MINUTE_BAR_TYPES = frozenset({"5m", "15m", "30m", "60m"})
_BS_LOCK = threading.RLock()
_BLACKLIST_MARKERS = ("黑名单", "blacklist", "与管理员联系")
_BLACKLIST_ERROR_CODES = frozenset({"10001011"})
_BLACKLIST_HELP = (
    "BaoStock blocked the current public IP. Official limits: no concurrent "
    "connections and no more than 50,000 API requests per day. Blacklist duration "
    "is 12 hours multiplied by the number of incidents in the current calendar year. "
    "If https://www.baostock.com/blacklist shows no release time, wait 5 minutes and "
    "refresh; for other cases contact the BaoStock admin through the official QQ group."
)
_SESSION_ERROR_MARKERS = (
    "用户未登录",
    "网络接收错误",
    "网络",
    "连接",
    "断开",
    "超时",
    "timed out",
    "timeout",
    "connection",
    "network",
    "socket",
    "broken pipe",
    "reset by peer",
)


def _format_minute_datetime(date: str, time: str) -> str:
    """BaoStock 分钟 time 形如 20260603093500000，拼成可读时间戳。"""
    if len(time) >= 14:
        return f"{date} {time[8:10]}:{time[10:12]}:{time[12:14]}"
    return f"{date} {time}" if time else date


class BaoStockProvider(IDataProvider):
    provider_name = "baostock"

    def __init__(self) -> None:
        self._session_open = False
        self._guard = BaoStockGuard()

    @staticmethod
    def _is_blacklist_message(message: str) -> bool:
        lowered = str(message or "").lower()
        return any(marker in lowered for marker in _BLACKLIST_MARKERS)

    def _raise_result_error(self, result, context: str) -> None:
        error_code = str(getattr(result, "error_code", "0") or "0")
        if error_code == "0":
            return
        message = str(getattr(result, "error_msg", "") or "").strip()
        if error_code in _BLACKLIST_ERROR_CODES or self._is_blacklist_message(message):
            try:
                cooldown = self._guard.record_blacklist()
            except Exception as exc:
                cooldown = f"Local cooldown state could not be updated: {exc}"
            raise ProviderBlockedError(
                f"{_BLACKLIST_HELP} {cooldown} BaoStock: {message} ({error_code})"
            )
        raise RuntimeError(f"{context}: {message} ({error_code})")

    def _open_session_locked(self) -> None:
        self._guard.acquire_session()
        try:
            self._guard.reserve_requests(1, "login")
            prev = self._set_timeout(30)
            try:
                lg = bs.login()
                self._raise_result_error(lg, "BaoStock login failed")
                self._session_open = True
            finally:
                self._restore_timeout(prev)
        except Exception:
            self._guard.release_session()
            raise

    def _close_session_locked(self, force: bool = False) -> None:
        if not force and not self._session_open:
            self._guard.release_session()
            return
        try:
            self._guard.reserve_requests(1, "logout")
            bs.logout()
        except ProviderBlockedError:
            raise
        except Exception:
            pass
        finally:
            self._session_open = False
            self._guard.release_session()

    def _discard_session_locked(self) -> None:
        self._session_open = False
        self._guard.release_session()

    def _ensure_session_locked(self) -> None:
        if not self._session_open:
            self._open_session_locked()

    @staticmethod
    def _is_session_error(message: str) -> bool:
        lowered = message.lower()
        return any(marker in lowered for marker in _SESSION_ERROR_MARKERS)

    def _next_result(self, result, operation: str) -> bool:
        """Count a request only when ResultData.next() will fetch another page."""
        try:
            data = result.data
            cur_row_num = int(result.cur_row_num)
            needs_next_page = (
                bool(data)
                and len(data) >= BAOSTOCK_PER_PAGE_COUNT
                and cur_row_num >= len(data)
            )
        except (AttributeError, TypeError, ValueError):
            needs_next_page = False
        if needs_next_page:
            self._guard.reserve_requests(1, operation)
        return result.next()

    def begin_session(self) -> None:
        with _BS_LOCK:
            if self._session_open:
                return
            self._open_session_locked()

    def end_session(self) -> None:
        with _BS_LOCK:
            if not self._session_open:
                return
            self._close_session_locked()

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
            try:
                self._open_session_locked()
                return True, "Available"
            except ProviderBlockedError as exc:
                return False, str(exc)
            except Exception as e:
                return False, str(e)
            finally:
                if self._session_open:
                    self._close_session_locked()

    def list_codes(self, trade_date: str | None = None) -> list[str]:
        with _BS_LOCK:
            opened_here = not self._session_open
            prev = self._set_timeout(15)
            try:
                if opened_here:
                    self._open_session_locked()
                day = trade_date or self.latest_trade_date()
                self._guard.reserve_requests(1, "query_all_stock")
                rs = bs.query_all_stock(day=day)
                self._raise_result_error(rs, "BaoStock stock list query failed")
                rows: list[str] = []
                while rs.error_code == "0" and self._next_result(
                    rs, "query_all_stock page"
                ):
                    code = rs.get_row_data()[0]
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3"):
                        rows.append(code)
                self._raise_result_error(rs, "BaoStock stock list query failed")
                return sorted(set(rows))
            except ProviderBlockedError:
                self._discard_session_locked()
                raise
            finally:
                if opened_here and self._session_open:
                    self._close_session_locked()
                self._restore_timeout(prev)

    def list_codes_with_name(self, trade_date: str | None = None) -> list[dict]:
        with _BS_LOCK:
            opened_here = not self._session_open
            prev = self._set_timeout(15)
            try:
                if opened_here:
                    self._open_session_locked()
                by_code: dict[str, str] = {}
                self._guard.reserve_requests(1, "query_stock_basic")
                rs_basic = bs.query_stock_basic()
                self._raise_result_error(rs_basic, "BaoStock stock info query failed")
                while rs_basic.error_code == "0" and self._next_result(
                    rs_basic, "query_stock_basic page"
                ):
                    row = rs_basic.get_row_data()
                    code = str(row[0]).strip() if len(row) > 0 else ""
                    name = str(row[1]).strip() if len(row) > 1 else ""
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3") or code.startswith("bj."):
                        if code and code not in by_code:
                            by_code[code] = name or code
                self._raise_result_error(rs_basic, "BaoStock stock info query failed")
                day = trade_date or self.latest_trade_date()
                self._guard.reserve_requests(1, "query_all_stock")
                rs_all = bs.query_all_stock(day=day)
                self._raise_result_error(rs_all, "BaoStock stock list query failed")
                while rs_all.error_code == "0" and self._next_result(
                    rs_all, "query_all_stock page"
                ):
                    row = rs_all.get_row_data()
                    code = str(row[0]).strip() if len(row) > 0 else ""
                    if code.startswith("sh.6") or code.startswith("sz.0") or code.startswith("sz.3") or code.startswith("bj."):
                        if code and code not in by_code:
                            by_code[code] = code
                self._raise_result_error(rs_all, "BaoStock stock list query failed")
                return [{"code": c, "name": n} for c, n in sorted(by_code.items(), key=lambda x: x[0])]
            except ProviderBlockedError:
                self._discard_session_locked()
                raise
            finally:
                if opened_here and self._session_open:
                    self._close_session_locked()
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
            prev = self._set_timeout(12)
            try:
                self._ensure_session_locked()
                try:
                    return self._query_kline_locked(
                        code, fields, start_date, end_date, frequency, is_minute
                    )
                except ProviderBlockedError:
                    self._discard_session_locked()
                    raise
                except Exception as exc:
                    if not self._is_session_error(str(exc)):
                        raise
                    self._close_session_locked(force=True)
                    self._ensure_session_locked()
                    try:
                        return self._query_kline_locked(
                            code, fields, start_date, end_date, frequency, is_minute
                        )
                    except Exception:
                        self._close_session_locked(force=True)
                        raise
            finally:
                self._restore_timeout(prev)

    def _query_kline_locked(
        self,
        code: str,
        fields: str,
        start_date: str,
        end_date: str,
        frequency: str,
        is_minute: bool,
    ) -> list[CanonicalBar]:
        self._guard.reserve_requests(1, f"query_history_k_data_plus:{frequency}")
        rs = bs.query_history_k_data_plus(
            code, fields,
            start_date=start_date, end_date=end_date,
            frequency=frequency, adjustflag="3",
        )
        self._raise_result_error(rs, f"{code} fetch failed")

        bars: list[CanonicalBar] = []
        while rs.error_code == "0" and self._next_result(
            rs, f"query_history_k_data_plus page:{code}"
        ):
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
        self._raise_result_error(rs, f"{code} fetch failed")
        return bars

    def fetch_daily(self, code: str, start_date: str, end_date: str) -> Iterable[CanonicalBar]:
        return self.fetch_kline(code, start_date, end_date, "daily")
