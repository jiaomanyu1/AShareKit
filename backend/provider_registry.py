from providers.baostock_provider import BaoStockProvider
from providers.base import IDataProvider


def get_provider(name: str) -> IDataProvider:
    key = name.strip().lower()
    if key == "baostock":
        return BaoStockProvider()
    raise ValueError(f"Unsupported data source: {name}")
