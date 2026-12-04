/** 将用户输入规范为 sh.600000 / sz.000001 等形式 */
export function normalizeStockCode(input: string): string {
  const text = input.trim().toLowerCase().replace(/_/g, ".");
  if (!text) return "";
  if (text.includes(".")) return text;

  const prefixed = text.match(/^(sh|sz|bj)(\d{6})$/);
  if (prefixed) return `${prefixed[1]}.${prefixed[2]}`;

  if (/^\d{6}$/.test(text)) {
    if (text.startsWith("6")) return `sh.${text}`;
    if (text.startsWith("0") || text.startsWith("3")) return `sz.${text}`;
    if (text.startsWith("8") || text.startsWith("4")) return `bj.${text}`;
  }
  return text;
}
