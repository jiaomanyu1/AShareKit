import dayjs, { type Dayjs } from "dayjs";
import type { BarType } from "../types/asharekit";
import { isMinuteBarType } from "./barType";

/** BaoStock 官方数据入库时间说明（展示用） */
export const BAOSTOCK_UPDATE_SCHEDULE = [
  "当前交易日 17:30 — 完成日K线数据入库",
  "当前交易日 18:00 — 完成复权因子数据入库",
  "当前交易日 20:00 — 完成分钟K线数据入库",
  "第二自然日 01:30 — 完成前一交易日「其它财务报告数据」入库",
  "周六 17:30 — 完成周K线数据入库",
  "每月1号 17:30 — 完成上月月K线数据入库"
] as const;

export type LatestAvailability = {
  available: boolean;
  reason: string;
  nextAvailableAt?: Dayjs;
};

/** 判断「下载当日最新」是否已到可下载时间（仅 BaoStock 规则，工作日本地时间） */
/** 日期范围是否包含今天（用于「指定日期」下载） */
export function rangeIncludesToday(
  startDate: string,
  endDate: string,
  now: Dayjs = dayjs()
): boolean {
  const today = now.format("YYYY-MM-DD");
  const start = startDate <= endDate ? startDate : endDate;
  const end = startDate <= endDate ? endDate : startDate;
  return today >= start && today <= end;
}

/** 指定日期/范围若包含今天，按 BaoStock 入库时间判断是否可下载 */
export function checkSpecifiedDateDownloadAvailable(
  barType: BarType,
  startDate: string,
  endDate: string,
  now: Dayjs = dayjs()
): LatestAvailability {
  if (!rangeIncludesToday(startDate, endDate, now)) {
    return { available: true, reason: "" };
  }
  const latest = checkLatestDownloadAvailable(barType, now);
  if (!latest.available) {
    return {
      ...latest,
      reason: `所选日期包含今天，${latest.reason}`
    };
  }
  return latest;
}

/** 上一交易日（跳过周末，不含当日） */
export function getPreviousTradingDay(from: Dayjs = dayjs()): Dayjs {
  let d = from.startOf("day").subtract(1, "day");
  while (d.day() === 0 || d.day() === 6) {
    d = d.subtract(1, "day");
  }
  return d;
}

/** 快捷选日结束日：当日可下载则用今天，否则用上一交易日 */
export function resolveQuickPickEndDate(barType: BarType, now: Dayjs = dayjs()): Dayjs {
  if (checkLatestDownloadAvailable(barType, now).available) {
    return now.startOf("day");
  }
  return getPreviousTradingDay(now);
}

export function checkLatestDownloadAvailable(barType: BarType, now: Dayjs = dayjs()): LatestAvailability {
  const dow = now.day();
  if (dow === 0 || dow === 6) {
    return {
      available: false,
      reason: "周末无当日行情入库，请将下载日期改为最近交易日"
    };
  }

  const minutes = now.hour() * 60 + now.minute();

  if (barType === "daily") {
    const threshold = 17 * 60 + 30;
    if (minutes < threshold) {
      const next = now.hour(17).minute(30).second(0).millisecond(0);
      return {
        available: false,
        reason: `日K线约 17:30 入库，当前 ${now.format("HH:mm")} 暂不可下载当日数据`,
        nextAvailableAt: next
      };
    }
    return { available: true, reason: "日K线已更新，可下载当日数据" };
  }

  if (isMinuteBarType(barType)) {
    const threshold = 20 * 60;
    if (minutes < threshold) {
      const next = now.hour(20).minute(0).second(0).millisecond(0);
      return {
        available: false,
        reason: `分钟K线约 20:00 入库，当前 ${now.format("HH:mm")} 暂不可下载当日数据`,
        nextAvailableAt: next
      };
    }
    return { available: true, reason: "分钟K线已更新，可下载当日数据" };
  }

  return { available: true, reason: "" };
}

export function formatCountdown(target: Dayjs, now: Dayjs = dayjs()): string {
  const diff = target.diff(now, "second");
  if (diff <= 0) return "即将可用";
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  if (h > 0) return `约 ${h} 小时 ${m} 分钟后可用`;
  if (m > 0) return `约 ${m} 分钟后可用`;
  return "约 1 分钟内可用";
}

export function parseDateInput(text: string | undefined | null): string | null {
  if (!text) return null;
  const raw = text.trim();
  if (!raw) return null;
  const normalized = raw.replace(/\//g, "-");
  const d = dayjs(normalized, ["YYYY-MM-DD", "YYYYMMDD"], true);
  return d.isValid() ? d.format("YYYY-MM-DD") : null;
}
