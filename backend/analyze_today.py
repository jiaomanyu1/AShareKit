import sys, os, io
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# GBK safe output
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='gbk', errors='replace')

from provider_registry import get_provider

today = "2026-06-09"
code = "sz.002354"
stock_name = "\u5929\u5a31\u6570\u79d1"  # 天娱数科

provider = get_provider("baostock")

def nf(v):
    if v is None or v == "None" or v == "":
        return 0.0
    return float(v)

print("=" * 66)
print("  %s(%s) \u4eca\u65e5\u8d70\u52bf\u5206\u6790 @ 2026-06-09 14:28" % (stock_name, code))
print("  [\u5468\u4e8c | \u4ea4\u6613\u4e2d]")
print("=" * 66)

# A. 5-minute K-line
bars_5m = list(provider.fetch_kline(code, today, today, "5m"))
print("\n>> 5\u5206\u949fK\u7ebf (%d \u6839)" % len(bars_5m))
print("%-8s %8s %8s %8s %8s %10s %12s" % ("\u65f6\u95f4", "\u5f00\u76d8", "\u6536\u76d8", "\u6700\u9ad8", "\u6700\u4f4e", "\u6210\u4ea4\u91cf", "\u6210\u4ea4\u989d"))
print("-" * 66)
for b in bars_5m:
    t = b.date.split(" ")[1][:5] if " " in b.date else b.date
    print("%8s %8.2f %8.2f %8.2f %8.2f %10d %12.2f" % (t, nf(b.open), nf(b.close), nf(b.high), nf(b.low), int(nf(b.volume)), nf(b.amount)))

# B. Daily K-line (recent)
bars_day = list(provider.fetch_kline(code, "2026-05-01", today, "daily"))
print("\n>> \u8fd1\u671f\u65e5\u7ebf\u6570\u636e (\u6700\u65b0%d\u6761)" % min(10, len(bars_day)))
print("%-10s %8s %8s %8s %8s %8s %10s" % ("\u65e5\u671f", "\u5f00\u76d8", "\u6536\u76d8", "\u6700\u9ad8", "\u6700\u4f4e", "\u6da8\u8dcc\u5e45", "\u6210\u4ea4\u91cf"))
print("-" * 66)
for b in bars_day[-10:]:
    pct = nf(b.pctChg)
    print("%-10s %8.2f %8.2f %8.2f %8.2f %7.2f%% %10d" % (b.date, nf(b.open), nf(b.close), nf(b.high), nf(b.low), pct, int(nf(b.volume))))

# C. Comprehensive analysis
print("\n>> \u8d8b\u52bf\u5206\u6790")
if bars_5m:
    opens = [nf(b.open) for b in bars_5m]
    closes = [nf(b.close) for b in bars_5m]
    highs = [nf(b.high) for b in bars_5m]
    lows = [nf(b.low) for b in bars_5m]

    o = opens[0]
    c = closes[-1]
    h = max(highs)
    l = min(lows)
    chg = c - o
    chg_pct = (chg / o * 100) if o else 0
    amp = ((h - l) / o * 100) if o else 0

    print("  \u5f00\u76d8: %.2f | \u73b0\u4ef7: %.2f (%+.2f%%)" % (o, c, chg_pct))
    print("  \u6700\u9ad8: %.2f | \u6700\u4f4e: %.2f | \u632f\u5e45: %.2f%%" % (h, l, amp))

    if chg_pct > 2:
        print("  \u7ed3\u8bba: \u5f3a\u52bf\u4e0a\u6da8\uff0c\u5f00\u76d8\u540e\u6301\u7eed\u8d70\u9ad8")
    elif chg_pct > 0.5:
        print("  \u7ed3\u8bba: \u9707\u8361\u504f\u5f3a\uff0c\u5c0f\u5e45\u4e0a\u6da8")
    elif chg_pct > -0.5:
        print("  \u7ed3\u8bba: \u6a2a\u76d8\u9707\u8361\uff0c\u591a\u7a7a\u5e73\u8861")
    elif chg_pct > -2:
        print("  \u7ed3\u8bba: \u9707\u8361\u504f\u5f31\uff0c\u5c0f\u5e45\u4e0b\u8dcc")
    else:
        print("  \u7ed3\u8bba: \u5f31\u52bf\u4e0b\u8dcc\uff0c\u7a7a\u65b9\u4e3b\u5bfc")

    vols = [nf(b.volume) for b in bars_5m]
    avg_vol = sum(vols) / len(vols) if vols else 0
    max_vol = max(vols) if vols else 0
    print("  \u5747\u91cf: %.0f | \u6700\u5927\u91cf: %.0f" % (avg_vol, max_vol))

    tail = [b for b in bars_5m if "14:" in b.date.split(" ")[1][:5]]
    if tail:
        t_open = nf(tail[0].open)
        t_close = nf(tail[-1].close)
        t_chg = (t_close - t_open) / t_open * 100 if t_open else 0
        if t_chg > 0.5:
            print("  \u5c3e\u76d8(14:00\u540e): \u62c9\u5347 %+.2f%%" % t_chg)
        elif t_chg < -0.5:
            print("  \u5c3e\u76d8(14:00\u540e): \u56de\u843d %+.2f%%" % t_chg)
        else:
            print("  \u5c3e\u76d8(14:00\u540e): \u6a2a\u76d8 %+.2f%%" % t_chg)
else:
    if bars_day:
        last = bars_day[-1]
        if last.date == today:
            print("  \u5f00\u76d8: %.2f" % nf(last.open))
            print("  \u6700\u65b0: %.2f (%+.2f%%)" % (nf(last.close), nf(last.pctChg)))
            print("  \u6700\u9ad8: %.2f | \u6700\u4f4e: %.2f" % (nf(last.high), nf(last.low)))
            print("  \u7ed3\u8bba: \u57fa\u4e8e\u65e5\u7ebf\u6570\u636e, \u6da8\u8dcc\u5e45%+.2f%%" % nf(last.pctChg))
        else:
            print("  \u4eca\u65e5\u65e5\u7ebf\u6570\u636e\u6682\u672a\u751f\u6210 (\u6700\u65b0\u53ef\u7528: %s)" % last.date)
            print("  \u5efa\u8bae: \u6536\u76d8\u540e(\u7ea615:30)\u518d\u67e5\u8be2")
    else:
        print("  \u672a\u83b7\u53d6\u5230\u4efb\u4f55\u6709\u6548\u6570\u636e")

print("\n" + "=" * 66)
print("  \u6570\u636e\u6e90: BaoStock | \u8bf4\u660e: \u5206\u949fK\u7ebf\u975e\u5b9e\u65f6,\u53ef\u80fd\u6709\u5ef6\u8fdf")
print("  [\u6295\u8d44\u6709\u98ce\u9669, \u4ee5\u4e0a\u4ec5\u4f9b\u5206\u6790\u53c2\u8003]")
print("=" * 66)
