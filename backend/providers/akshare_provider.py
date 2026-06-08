from __future__ import annotations



from typing import Iterable



try:

    import akshare as ak

except ImportError:  # pragma: no cover

    ak = None



try:

    import requests

except ImportError:  # pragma: no cover

    requests = None



from core.models import CanonicalBar

from providers.base import IDataProvider



# AKShare stock_zh_a_hist 成交量单位为「手」，BaoStock 为「股」（1 手 = 100 股）

_VOLUME_LOT_TO_SHARE = 100





def _ak_volume_to_shares(raw_volume) -> str:

    try:

        lots = int(float(raw_volume))

    except (TypeError, ValueError):

        return str(raw_volume)

    return str(lots * _VOLUME_LOT_TO_SHARE)





def _ak_preclose(close: float, row, prev_close: str) -> str:

    if prev_close:

        return prev_close

    if "涨跌额" in row.index:

        try:

            change = float(row["涨跌额"])

            return f"{close - change:.4f}".rstrip("0").rstrip(".")

        except (TypeError, ValueError):

            pass

    if "涨跌幅" in row.index:

        try:

            pct = float(row["涨跌幅"])

            if pct != -100:

                prev = close / (1 + pct / 100)

                return f"{prev:.4f}".rstrip("0").rstrip(".")

        except (TypeError, ValueError):

            pass

    return str(close)





def _ak_pct_chg(close: float, preclose: str, row) -> str:

    try:

        prev = float(preclose)

        if prev:

            return f"{(close - prev) / prev * 100:.6f}".rstrip("0").rstrip(".")

    except (TypeError, ValueError):

        pass

    if "涨跌幅" in row.index and row["涨跌幅"] is not None:

        return str(row["涨跌幅"])

    return ""





def is_connection_error(exc: Exception) -> bool:

    if requests is not None and isinstance(exc, requests.exceptions.RequestException):

        return True

    text = str(exc).lower()

    return "connection" in text or "remotedisconnected" in text.replace(" ", "")





def describe_akshare_kline_error(exc: Exception) -> str:

    if is_connection_error(exc):

        return (

            "AKShare 无法连接东方财富 K 线接口（push2his.eastmoney.com），远端主动断开连接。"

            "常见原因：网络限制、防火墙/代理拦截，或请求过于频繁被限流。"

            "请检查网络与代理设置，或改用 BaoStock 数据源。"

        )

    return f"AKShare 拉取 K 线失败：{exc}"





class AKShareProvider(IDataProvider):

    provider_name = "akshare"



    def health_check(self) -> tuple[bool, str]:

        if ak is None:

            return False, "未安装 akshare，请运行 pip install akshare"

        try:

            ak.stock_zh_a_hist(

                symbol="600000",

                period="daily",

                start_date="20240102",

                end_date="20240105",

                adjust="",

            )

            return True, "可用"

        except Exception as exc:

            return False, describe_akshare_kline_error(exc)



    def list_codes(self, trade_date: str | None = None) -> list[str]:

        if ak is None:

            raise RuntimeError("未安装 akshare")

        df = ak.stock_info_a_code_name()

        rows = []

        for code in df["code"].astype(str).tolist():

            if code.startswith("6"):

                rows.append(f"sh.{code}")

            elif code.startswith("0") or code.startswith("3"):

                rows.append(f"sz.{code}")

        return sorted(set(rows))



    def list_codes_with_name(self, trade_date: str | None = None) -> list[dict]:

        if ak is None:

            raise RuntimeError("未安装 akshare")



        df = ak.stock_info_a_code_name()

        if df is None or df.empty:

            return []



        # 列名在不同版本 akshare 里可能略有差异，做一点容错

        code_col = "code" if "code" in df.columns else df.columns[0]

        name_candidates = ["name", "股票简称", "证券简称", "公司简称", "公司名称"]

        name_col = next((c for c in name_candidates if c in df.columns), None) or ("name" if "name" in df.columns else df.columns[1] if len(df.columns) > 1 else code_col)



        by_code: dict[str, str] = {}

        for _, row in df.iterrows():

            raw_code = str(row[code_col]).strip()

            if not raw_code:

                continue

            if raw_code.startswith("6"):

                code = f"sh.{raw_code}"

            elif raw_code.startswith("0") or raw_code.startswith("3"):

                code = f"sz.{raw_code}"

            else:

                continue



            name = str(row[name_col]).strip() if row[name_col] is not None else code

            if code not in by_code:

                by_code[code] = name



        return [{"code": c, "name": n} for c, n in sorted(by_code.items(), key=lambda x: x[0])]



    def fetch_daily(self, code: str, start_date: str, end_date: str) -> Iterable[CanonicalBar]:

        if ak is None:

            raise RuntimeError("未安装 akshare")

        symbol = code.split(".")[1]

        start_fmt = start_date.replace("-", "")

        end_fmt = end_date.replace("-", "")

        try:

            df = ak.stock_zh_a_hist(

                symbol=symbol,

                period="daily",

                start_date=start_fmt,

                end_date=end_fmt,

                adjust="",

            )

        except Exception as exc:

            raise RuntimeError(describe_akshare_kline_error(exc)) from exc

        bars: list[CanonicalBar] = []

        prev_close = ""

        for _, row in df.iterrows():

            close_val = float(row["收盘"])

            close = str(row["收盘"])

            preclose = _ak_preclose(close_val, row, prev_close)

            pct_chg = _ak_pct_chg(close_val, preclose, row)

            bars.append(

                CanonicalBar(

                    date=str(row["日期"]),

                    code=code,

                    open=str(row["开盘"]),

                    high=str(row["最高"]),

                    low=str(row["最低"]),

                    close=close,

                    preclose=preclose,

                    volume=_ak_volume_to_shares(row["成交量"]),

                    amount=str(row["成交额"]),

                    adjustflag="3",

                    turn=str(row["换手率"]) if "换手率" in row else "",

                    tradestatus="1",

                    pctChg=pct_chg,

                )

            )

            prev_close = close

        return bars


