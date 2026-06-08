export const BAOSTOCK_SCHEDULE_ZH = [
  "当前交易日 17:30 — 完成日K线数据入库",
  "当前交易日 18:00 — 完成复权因子数据入库",
  "当前交易日 20:00 — 完成分钟K线数据入库",
  "第二自然日 01:30 — 完成前一交易日「其它财务报告数据」入库",
  "周六 17:30 — 完成周K线数据入库",
  "每月1号 17:30 — 完成上月月K线数据入库"
] as const;

export const BAOSTOCK_SCHEDULE_EN = [
  "Trading day 17:30 — Daily bars available",
  "Trading day 18:00 — Adjustment factors available",
  "Trading day 20:00 — Intraday bars available",
  "Next calendar day 01:30 — Previous day other financial reports",
  "Saturday 17:30 — Weekly bars available",
  "1st of month 17:30 — Previous month monthly bars available"
] as const;
