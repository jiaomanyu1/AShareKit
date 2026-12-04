export const APP_LOCALES = [
  "en-US",
  "fr-FR",
  "it-IT",
  "de-DE",
  "es-ES",
  "da-DK",
  "uk-UA",
  "ru-RU",
  "bg-BG",
  "hu-HU",
  "id-ID",
  "tr-TR",
  "el-GR",
  "no-NO",
  "cs-CZ",
  "ja-JP",
  "pl-PL",
  "th-TH",
  "sv-SE",
  "zh-CN",
  "zh-TW",
  "ro-RO",
  "fi-FI",
  "nl-NL",
  "pt-BR",
  "pt-PT",
  "es-419",
  "vi-VN",
  "ar-SA",
  "ko-KR",
  "ms-MY"
] as const;

export type AppLocale = (typeof APP_LOCALES)[number];

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (APP_LOCALES as readonly string[]).includes(value);
}

export type MessageTree = {
  [key: string]: string | MessageTree;
};
