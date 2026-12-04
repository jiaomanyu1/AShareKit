import type { BarType } from "../types/asharekit";

export function isMinuteBarType(barType: BarType): boolean {
  return barType !== "daily";
}
