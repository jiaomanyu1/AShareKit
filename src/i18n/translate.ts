import type { AppLocale, MessageTree } from "./types";
import enUS from "./locales/en-US";
import zhCN from "./locales/zh-CN";
import translationOverrides from "./translationOverrides";

const catalogs: Partial<Record<AppLocale, MessageTree>> = {
  "zh-CN": zhCN,
  "en-US": enUS
};

const cachedExtra: Partial<Record<AppLocale, Record<string, string>>> = {};

export async function loadExtraTranslations(locale: AppLocale): Promise<void> {
  if (locale === "en-US" || locale === "zh-CN" || cachedExtra[locale]) return;
  const mod = await import("./extraTranslations");
  Object.assign(cachedExtra, mod.default);
}

function lookup(tree: MessageTree | undefined, parts: string[]): string | undefined {
  let node: string | MessageTree | undefined = tree;
  for (const part of parts) {
    if (!node || typeof node === "string") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

export function getMessage(locale: AppLocale, key: string): string | undefined {
  const parts = key.split(".");
  const overrides = translationOverrides[locale];
  if (overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
    return overrides[key];
  }
  const flat = cachedExtra[locale];
  if (flat && Object.prototype.hasOwnProperty.call(flat, key)) {
    return flat[key];
  }
  return (
    lookup(cachedExtra[locale], parts) ??
    lookup(catalogs[locale], parts) ??
    lookup(enUS, parts) ??
    lookup(zhCN, parts)
  );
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
    const text = getMessage(locale, key) ?? key;
    return formatMessage(text, vars);
  };
}
