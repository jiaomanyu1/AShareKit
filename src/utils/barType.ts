import type { BarType } from "../types/asharekit";

export const BAR_TYPE_OPTIONS: { value: BarType; label: string }[] = [
  { value: "daily", label: "日线" },
  { value: "5m", label: "5分钟" },
  { value: "15m", label: "15分钟" },
  { value: "30m", label: "30分钟" },
  { value: "60m", label: "60分钟" }
];

export function barTypeLabel(barType: BarType): string {
  return BAR_TYPE_OPTIONS.find((item) => item.value === barType)?.label ?? barType;
}

export function isMinuteBarType(barType: BarType): boolean {
  return barType !== "daily";
}

export function isBaostockMinuteBar(barType: BarType): boolean {
  return isMinuteBarType(barType);
}
