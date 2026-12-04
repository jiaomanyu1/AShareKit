from dataclasses import dataclass

CSV_FIELDS = [
    "date",
    "code",
    "name",
    "open",
    "high",
    "low",
    "close",
    "preclose",
    "volume",
    "amount",
    "adjustflag",
    "turn",
    "tradestatus",
    "pctChg",
]


@dataclass
class CanonicalBar:
    date: str
    code: str
    open: str
    high: str
    low: str
    close: str
    preclose: str
    volume: str
    amount: str
    adjustflag: str = "3"
    turn: str = ""
    tradestatus: str = "1"
    pctChg: str = ""

    def to_csv_row(self, stock_name: str) -> list[str]:
        return [
            self.date,
            self.code,
            stock_name,
            self.open,
            self.high,
            self.low,
            self.close,
            self.preclose,
            self.volume,
            self.amount,
            self.adjustflag,
            self.turn,
            self.tradestatus,
            self.pctChg,
        ]
