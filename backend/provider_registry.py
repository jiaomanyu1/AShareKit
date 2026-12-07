from providers.baostock_provider import BaoStockProvider
from providers.base import IDataProvider
from providers.sina_provider import SinaProvider


def get_provider(name: str) -> IDataProvider:
    key = name.strip().lower()
    if key == "baostock":
        return BaoStockProvider()
    if key in {"sina", "sina_finance", "sinafinance"}:
        return SinaProvider()
    raise ValueError(f"Unsupported data source: {name}")
