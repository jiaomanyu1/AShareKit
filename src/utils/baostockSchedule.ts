import dayjs, { type Dayjs } from "dayjs";
import type { BarType } from "../types/asharekit";
import type { TranslateFn } from "../i18n/translate";
import { isMinuteBarType } from "./barType";

export type LatestAvailability = {
  available: boolean;
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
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
    return { available: true };
  }
  return checkLatestDownloadAvailable(barType, now);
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
      reasonKey: "baostock.weekend"
    };
  }

  const minutes = now.hour() * 60 + now.minute();

  if (barType === "daily") {
    const threshold = 17 * 60 + 30;
    if (minutes < threshold) {
      const next = now.hour(17).minute(30).second(0).millisecond(0);
      return {
        available: false,
        reasonKey: "baostock.dailyWait",
        reasonVars: { time: now.format("HH:mm") },
        nextAvailableAt: next
      };
    }
    return { available: true, reasonKey: "baostock.dailyReady" };
  }

  if (isMinuteBarType(barType)) {
    const threshold = 20 * 60;
    if (minutes < threshold) {
      const next = now.hour(20).minute(0).second(0).millisecond(0);
      return {
        available: false,
        reasonKey: "baostock.minuteWait",
        reasonVars: { time: now.format("HH:mm") },
        nextAvailableAt: next
      };
    }
    return { available: true, reasonKey: "baostock.minuteReady" };
  }

  return { available: true };
}

export function formatCountdown(target: Dayjs, now: Dayjs = dayjs(), t?: TranslateFn): string {
  const diff = target.diff(now, "second");
  if (diff <= 0) return t ? t("baostock.countdownReady") : "Available soon";
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  if (h > 0) return t ? t("baostock.countdownHours", { h, m }) : `About ${h}h ${m}m until available`;
  if (m > 0) return t ? t("baostock.countdownMinutes", { m }) : `About ${m}m until available`;
  return t ? t("baostock.countdownMinute") : "About 1 minute until available";
}

export function parseDateInput(text: string | undefined | null): string | null {
  if (!text) return null;
  const raw = text.trim();
  if (!raw) return null;
  const normalized = raw.replace(/[./]/g, "-");
  const d = dayjs(normalized, ["YYYY-MM-DD", "YYYYMMDD"], true);
  return d.isValid() ? d.format("YYYY-MM-DD") : null;
}
