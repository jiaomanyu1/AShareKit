from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date
from typing import Iterable

from core.models import CanonicalBar


class ProviderBlockedError(RuntimeError):
    """Raised when a provider blocks the current IP/account and retrying would make it worse."""


class IDataProvider(ABC):
    provider_name: str

    def begin_session(self) -> None:
        """Open a long-lived provider session when supported."""

    def end_session(self) -> None:
        """Close the long-lived provider session."""

    @abstractmethod
    def health_check(self) -> tuple[bool, str]:
        raise NotImplementedError

    @abstractmethod
    def list_codes(self, trade_date: str | None = None) -> list[str]:
        raise NotImplementedError

    # 获取（代码 + 名称）用于自选股配置/查询。默认实现只有代码，名称退化为代码本身。
    def list_codes_with_name(self, trade_date: str | None = None) -> list[dict]:
        codes = self.list_codes(trade_date)
        return [{"code": code, "name": code} for code in codes]

    @abstractmethod
    def fetch_daily(self, code: str, start_date: str, end_date: str) -> Iterable[CanonicalBar]:
        raise NotImplementedError

    def fetch_kline(
        self, code: str, start_date: str, end_date: str, bar_type: str = "daily"
    ) -> Iterable[CanonicalBar]:
        if bar_type != "daily":
            raise RuntimeError(f"{self.provider_name} does not support {bar_type} bars")
        return self.fetch_daily(code, start_date, end_date)

    def latest_trade_date(self) -> str:
        return date.today().isoformat()
