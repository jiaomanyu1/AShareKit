import type { AppLocale, MessageTree } from "./types";
import enUS from "./locales/en-US";
import zhCN from "./locales/zh-CN";

const catalogs: Record<AppLocale, MessageTree> = {
  "zh-CN": zhCN,
  "en-US": enUS
};

export function getMessage(locale: AppLocale, key: string): string | undefined {
  const parts = key.split(".");
  let node: string | MessageTree | undefined = catalogs[locale];
  for (const part of parts) {
    if (!node || typeof node === "string") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

export function formatMessage(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name];
    return value === undefined || value === null ? `{${name}}` : String(value);
  });
}

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

export function createTranslator(locale: AppLocale): TranslateFn {
  return (key, vars) => {
    const text = getMessage(locale, key) ?? getMessage("zh-CN", key) ?? key;
    return formatMessage(text, vars);
  };
}
