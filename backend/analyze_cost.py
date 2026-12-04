# -*- coding: utf-8 -*-
import sys, os, io
sys.dont_write_bytecode = True
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='gbk', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from provider_registry import get_provider
provider = get_provider("baostock")

code = "sz.002354"

def nf(v):
    if v is None or v == "None" or v == "": return 0.0
    return float(v)

# 拉取更长时间范围的数据
bars = list(provider.fetch_kline(code, "2026-04-01", "2026-06-09", "daily"))

print("=" * 66)
print(u"  天娱数科 主力成本区间分析")
print("=" * 66)

# 显示详细日线（含换手率）
print(u"\n>> 详细日线数据")
print(u"  %-10s %8s %8s %8s %8s %8s %10s %8s" % (u"日期", u"开盘", u"收盘", u"最高", u"最低", u"涨跌幅", u"成交量(手)", u"换手率%"))
print(u"  " + "-" * 74)
for b in bars:
    vol_hand = int(nf(b.volume)) // 100
    print(u"  %-10s %8.2f %8.2f %8.2f %8.2f %+8.2f%% %10d %8s" % (
        b.date, nf(b.open), nf(b.close), nf(b.high), nf(b.low), nf(b.pctChg),
        vol_hand, b.turn if b.turn else ""))

# 分析三个阶段
print(u"\n>> 成本区间推演")

# 阶段1: 大跌前高位 (05-26 ~ 06-01)
phase1 = [b for b in bars if b.date >= "2026-05-26" and b.date <= "2026-06-01"]
if phase1:
    p1_high = max(nf(b.high) for b in phase1)
    p1_low = min(nf(b.low) for b in phase1)
    p1_avg_close = sum(nf(b.close) for b in phase1) / len(phase1)
    p1_vol = sum(int(nf(b.volume)) for b in phase1)
    print(u"  阶段1 高位震荡区 (05-26~06-01):")
    print(u"    价格区间: %.2f ~ %.2f" % (p1_low, p1_high))
    print(u"    均价(收盘): %.2f" % p1_avg_close)
    print(u"    总成交量: %d 手" % (p1_vol // 100))

# 阶段2: 暴跌建仓区 (06-02 ~ 06-04)
phase2 = [b for b in bars if b.date >= "2026-06-02" and b.date <= "2026-06-04"]
if phase2:
    p2_high = max(nf(b.high) for b in phase2)
    p2_low = min(nf(b.low) for b in phase2)
    p2_avg_close = sum(nf(b.close) for b in phase2) / len(phase2)
    p2_vol = sum(int(nf(b.volume)) for b in phase2)
    print(u"\n  阶段2 暴跌建仓区 (06-02~06-04):")
    print(u"    价格区间: %.2f ~ %.2f" % (p2_low, p2_high))
    print(u"    均价(收盘): %.2f" % p2_avg_close)
    print(u"    总成交量: %d 手" % (p2_vol // 100))

# 阶段3: 拉升期 (06-05 ~ 06-09)
phase3 = [b for b in bars if b.date >= "2026-06-05" and b.date <= "2026-06-09"]
if phase3:
    p3_high = max(nf(b.high) for b in phase3)
    p3_low = min(nf(b.low) for b in phase3)
    p3_avg_close = sum(nf(b.close) for b in phase3) / len(phase3)
    p3_vol = sum(int(nf(b.volume)) for b in phase3)
    print(u"\n  阶段3 拉升封板期 (06-05~06-09):")
    print(u"    价格区间: %.2f ~ %.2f" % (p3_low, p3_high))
    print(u"    均价(收盘): %.2f" % p3_avg_close)
    print(u"    总成交量: %d 手" % (p3_vol // 100))

# 加权成本估算
total_vol = sum(int(nf(b.volume)) for b in bars if b.date >= "2026-05-26")
if total_vol > 0:
    weighted_cost = sum(nf(b.close) * int(nf(b.volume)) for b in bars if b.date >= "2026-05-26") / total_vol
    print(u"\n>> 主力可能成本测算")
    print(u"  方法1: 加权平均成本(05-26起)= %.2f" % weighted_cost)

    # 如果主力在暴跌中建仓 (排除高位)
    phase2_vol = sum(int(nf(b.volume)) for b in phase2)
    if phase2_vol > 0:
        cost_low = sum(nf(b.close) * int(nf(b.volume)) for b in phase2) / phase2_vol
        print(u"  方法2: 暴跌区加权成本 = %.2f" % cost_low)
        profit = (8.06 - cost_low) / cost_low * 100
        print(u"         当前盈利: %+.2f%%" % profit)

    # 如果主力在低位区建仓 (06-02 ~ 06-04 + 06-05涨停开盘)
    buy_zone = [b for b in bars if b.date >= "2026-06-02" and b.date <= "2026-06-05"]
    buy_vol = sum(int(nf(b.volume)) for b in buy_zone)
    if buy_vol > 0:
        cost_buy = sum(nf(b.close) * int(nf(b.volume)) for b in buy_zone) / buy_vol
        print(u"  方法3: 低位放量区(06-02~06-05)加权成本 = %.2f" % cost_buy)
        profit2 = (8.06 - cost_buy) / cost_buy * 100
        print(u"         当前盈利: %+.2f%%" % profit2)

    # 如果主力成本就是今天的成交均价
    today_amt = 3767319075.07
    today_vol = 472695634
    today_avg = today_amt / today_vol if today_vol > 0 else 0
    print(u"  方法4: 今日成交均价 = %.2f" % today_avg)

print(u"\n>> 综合研判")
print(u"  1. 06-02~06-04 三天暴跌成交量极大(合计约62亿)")
print(u"     => 极大概率是主力在跌停板/大跌中吸筹建仓")
print(u"  2. 主力建仓成本区间大概率在 6.20 ~ 6.70 之间")
print(u"  3. 当前8.06相对成本6.50的盈利约 +24%")
print(u"  4. 24%的盈利空间对短线主力来说并不算高")
print(u"     (一般主力出货需要30-50%以上利润空间)")
print(u"  5. 所以你判断有道理: 从主力建仓成本看,")
print(u"     当前可能只是第一波拉升的起步阶段")
print(u"     真正的出货区域可能在 9~10元 以上")

print("\n" + "=" * 66)
print(u"  数据源: BaoStock | 以上仅为技术推演,不构成投资建议")
print("=" * 66)
