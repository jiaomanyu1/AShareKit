# -*- coding: utf-8 -*-
import sys, os, io, urllib.request, urllib.parse, json
sys.dont_write_bytecode = True
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='gbk', errors='replace')

# Try to get today's real-time data from Sina Finance
def get_sina_realtime(code):
    """Get real-time quote from Sina Finance"""
    # sz.002354 -> sz002354
    sina_code = code.replace(".", "")
    url = "http://hq.sinajs.cn/list=%s" % sina_code
    req = urllib.request.Request(url, headers={
        "Referer": "https://finance.sina.com.cn",
        "User-Agent": "Mozilla/5.0"
    })
    try:
        resp = urllib.request.urlopen(req, timeout=10)
        raw = resp.read()
        # Try to decode
        try:
            text = raw.decode("gbk")
        except:
            text = raw.decode("utf-8", errors="replace")
        return text
    except Exception as e:
        return None

stock_name = u"\u5929\u5a31\u6570\u79d1"
code = "sz.002354"

print("=" * 66)
print(u"  %s(%s) \u4eca\u65e5\u5206\u65f6\u56fe\u5206\u6790" % (stock_name, code))
print(u"  2026-06-09 14:28 (\u5468\u4e8c | \u4ea4\u6613\u4e2d)")
print("=" * 66)

# Method 1: Sina Finance real-time quote
print(u"\n>> \u5b9e\u65f6\u884c\u60c5 (Sina Finance)")
raw = get_sina_realtime(code)
if raw:
    print(u"  \u539f\u59cb\u6570\u636e:", raw[:200])
    # Parse: var hq_str_sz002354="name,open,preclose,current,high,low,...
    if "hq_str_" in raw:
        parts = raw.split("\"")
        if len(parts) >= 2:
            data = parts[1].split(",")
            if len(data) >= 10:
                name = data[0]
                open_p = float(data[1]) if data[1] else 0
                preclose = float(data[2]) if data[2] else 0
                cur = float(data[3]) if data[3] else 0
                high = float(data[4]) if data[4] else 0
                low = float(data[5]) if data[5] else 0
                vol = int(data[8]) if data[8] else 0
                amt = float(data[9]) if data[9] else 0
                chg = cur - preclose
                chg_pct = (chg / preclose * 100) if preclose else 0
                amp = ((high - low) / preclose * 100) if preclose else 0

                print(u"  \u540d\u79f0: %s" % name)
                print(u"  \u6628\u6536: %.2f" % preclose)
                print(u"  \u5f00\u76d8: %.2f" % open_p)
                print(u"  \u73b0\u4ef7: %.2f" % cur)
                print(u"  \u6700\u9ad8: %.2f" % high)
                print(u"  \u6700\u4f4e: %.2f" % low)
                print(u"  \u6da8\u8dcc\u989d: %+.2f (%+.2f%%)" % (chg, chg_pct))
                print(u"  \u632f\u5e45: %.2f%%" % amp)
                print(u"  \u6210\u4ea4\u91cf: %d \u624b" % (vol / 100))
                print(u"  \u6210\u4ea4\u989d: %.2f \u4e07" % (amt / 10000))

                # Trend analysis based on current vs open
                intra_chg = (cur - open_p) / open_p * 100 if open_p else 0
                print(u"\n>> \u8d8b\u52bf\u5224\u65ad")
                if chg_pct > 3:
                    print(u"  \u7ed3\u8bba: \u5f3a\u52bf\u4e0a\u6da8, \u5927\u76d8\u7ea2\u76d8, \u80a1\u4ef7\u5927\u5e45\u8d85\u8d8a\u6628\u6536")
                elif chg_pct > 1:
                    print(u"  \u7ed3\u8bba: \u9707\u8361\u4e0a\u884c, \u591a\u65b9\u5360\u4f18")
                elif chg_pct > -1:
                    print(u"  \u7ed3\u8bba: \u6a2a\u76d8\u9707\u8361, \u4ef7\u683c\u5728\u6628\u6536\u9644\u8fd1\u6ce2\u52a8")
                elif chg_pct > -3:
                    print(u"  \u7ed3\u8bba: \u9707\u8361\u4e0b\u884c, \u7a7a\u65b9\u538b\u5236")
                else:
                    print(u"  \u7ed3\u8bba: \u5f31\u52bf\u4e0b\u8dcc, \u80a1\u4ef7\u5927\u5e45\u8dcc\u7834\u6628\u6536")

                # intraday position
                if intra_chg > 1:
                    print(u"  \u5185\u76d8: \u4ef7\u683c\u5728\u5f00\u76d8\u4ef7\u4e4b\u4e0a\u8fd0\u884c, \u504f\u5f3a")
                elif intra_chg < -1:
                    print(u"  \u5185\u76d8: \u4ef7\u683c\u5728\u5f00\u76d8\u4ef7\u4e4b\u4e0b\u8fd0\u884c, \u504f\u5f31")
                else:
                    print(u"  \u5185\u76d8: \u4ef7\u683c\u5728\u5f00\u76d8\u4ef7\u9644\u8fd1\u8fd0\u884c")

                # Relative position: where is current price in the day's range
                day_range = high - low
                if day_range > 0:
                    rel_pos = (cur - low) / day_range * 100
                    if rel_pos > 80:
                        print(u"  \u4f4d\u7f6e: \u4eca\u65e5\u8fd0\u884c\u5728\u9ad8\u4f4d\u533a(%d%%),\u504f\u5f3a" % rel_pos)
                    elif rel_pos > 50:
                        print(u"  \u4f4d\u7f6e: \u4eca\u65e5\u8fd0\u884c\u5728\u4e2d\u4f4d\u533a\u4e0a\u65b9(%d%%),\u504f\u5f3a" % rel_pos)
                    elif rel_pos > 20:
                        print(u"  \u4f4d\u7f6e: \u4eca\u65e5\u8fd0\u884c\u5728\u4e2d\u4f4d\u533a\u4e0b\u65b9(%d%%),\u504f\u5f31" % rel_pos)
                    else:
                        print(u"  \u4f4d\u7f6e: \u4eca\u65e5\u8fd0\u884c\u5728\u4f4e\u4f4d\u533a(%d%%),\u504f\u5f31" % rel_pos)

                # Volume analysis
                avg_vol_est = vol / 28800 if vol > 0 else 0  # ~28800 5-sec ticks in a day
                print(u"  \u6210\u4ea4\u91cf: \u5df2\u6210\u4ea4 %d \u4e07\u624b" % (vol / 1000000))
                print(u"  \u6210\u4ea4\u989d: \u5df2\u6210\u4ea4 %.2f \u4ebf" % (amt / 100000000))
            else:
                print(u"  \u89e3\u6790\u5931\u8d25: \u5b57\u6bb5\u4e0d\u8db3", len(data))
        else:
            print(u"  \u89e3\u6790\u5931\u8d25: \u65e0\u6548\u683c\u5f0f")
    else:
        print(u"  \u672a\u80fd\u89e3\u6790\u6570\u636e")
else:
    print(u"  \u65e0\u6cd5\u8fde\u63a5\u5230\u5b9e\u65f6\u6570\u636e\u6e90")

# Method 2: Daily K-line from BaoStock
print(u"\n>> \u8fd1\u671f\u65e5\u7ebf\u56de\u987e (BaoStock)")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from provider_registry import get_provider
provider = get_provider("baostock")
bars_day = list(provider.fetch_kline(code, "2026-05-26", "2026-06-08", "daily"))
print(u"  %-10s %8s %8s %8s %8s %8s" % (u"\u65e5\u671f", u"\u5f00\u76d8", u"\u6536\u76d8", u"\u6700\u9ad8", u"\u6700\u4f4e", u"\u6da8\u8dcc\u5e45"))
print("  " + "-" * 54)
for b in bars_day:
    def nf(v):
        if v is None or v == "None" or v == "": return 0.0
        return float(v)
    print(u"  %-10s %8.2f %8.2f %8.2f %8.2f %+7.2f%%" % (b.date, nf(b.open), nf(b.close), nf(b.high), nf(b.low), nf(b.pctChg)))

print(u"\n>> \u5c0f\u7ed3")
print(u"  \u8fd1\u671f\u8868\u73b0: \u8fde\u7eed\u4e24\u65e5\u6da8\u505c(06-05/06-08), \u4e3b\u529b\u8d44\u91d1\u660e\u663e")
print(u"  \u4eca\u65e5\u770b\u70b9: \u80fd\u5426\u5ef6\u7eed\u4e0a\u6da8\u52bf\u5934, \u5173\u6ce8\u6210\u4ea4\u91cf\u80fd\u5426\u5b88\u4f4f")
print(u"  \u98ce\u9669\u63d0\u793a: \u77ed\u7ebf\u6da8\u5e45\u8fc7\u5927,\u9700\u8b66\u60d5\u56de\u8c03\u98ce\u9669")
print("\n" + "=" * 66)
print(u"  \u6570\u636e\u6e90: Sina Finance(\u5b9e\u65f6) + BaoStock(\u65e5\u7ebf)")
print(u"  [\u6295\u8d44\u6709\u98ce\u9669, \u4ee5\u4e0a\u4ec5\u4f9b\u5206\u6790\u53c2\u8003]")
print("=" * 66)
