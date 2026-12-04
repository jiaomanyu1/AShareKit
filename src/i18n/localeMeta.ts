import type { AppLocale } from "./types";

export type LocaleMeta = {
  label: string;
  htmlLang: string;
  dayjs: string;
  rtl?: boolean;
};

export const LOCALE_META: Record<AppLocale, LocaleMeta> = {
  "en-US": { label: "English", htmlLang: "en", dayjs: "en" },
  "fr-FR": { label: "Français", htmlLang: "fr", dayjs: "fr" },
  "it-IT": { label: "Italiano", htmlLang: "it", dayjs: "it" },
  "de-DE": { label: "Deutsch", htmlLang: "de", dayjs: "de" },
  "es-ES": { label: "Español", htmlLang: "es", dayjs: "es" },
  "da-DK": { label: "Dansk", htmlLang: "da", dayjs: "da" },
  "uk-UA": { label: "Українська", htmlLang: "uk", dayjs: "uk" },
  "ru-RU": { label: "Русский", htmlLang: "ru", dayjs: "ru" },
  "bg-BG": { label: "Български", htmlLang: "bg", dayjs: "bg" },
  "hu-HU": { label: "Magyar", htmlLang: "hu", dayjs: "hu" },
  "id-ID": { label: "Bahasa Indonesia", htmlLang: "id", dayjs: "id" },
  "tr-TR": { label: "Türkçe", htmlLang: "tr", dayjs: "tr" },
  "el-GR": { label: "Ελληνικά", htmlLang: "el", dayjs: "el" },
  "no-NO": { label: "Norsk", htmlLang: "no", dayjs: "nb" },
  "cs-CZ": { label: "Čeština", htmlLang: "cs", dayjs: "cs" },
  "ja-JP": { label: "日本語", htmlLang: "ja", dayjs: "ja" },
  "pl-PL": { label: "Polski", htmlLang: "pl", dayjs: "pl" },
  "th-TH": { label: "ไทย", htmlLang: "th", dayjs: "th" },
  "sv-SE": { label: "Svenska", htmlLang: "sv", dayjs: "sv" },
  "zh-CN": { label: "简体中文", htmlLang: "zh-CN", dayjs: "zh-cn" },
  "zh-TW": { label: "繁體中文", htmlLang: "zh-TW", dayjs: "zh-tw" },
  "ro-RO": { label: "Română", htmlLang: "ro", dayjs: "ro" },
  "fi-FI": { label: "Suomi", htmlLang: "fi", dayjs: "fi" },
  "nl-NL": { label: "Nederlands", htmlLang: "nl", dayjs: "nl" },
  "pt-BR": { label: "Português (Brasil)", htmlLang: "pt-BR", dayjs: "pt-br" },
  "pt-PT": { label: "Português (Portugal)", htmlLang: "pt-PT", dayjs: "pt" },
  "es-419": { label: "Español (Latinoamérica)", htmlLang: "es-419", dayjs: "es" },
  "vi-VN": { label: "Tiếng Việt", htmlLang: "vi", dayjs: "vi" },
  "ar-SA": { label: "العربية", htmlLang: "ar", dayjs: "ar-sa", rtl: true },
  "ko-KR": { label: "한국어", htmlLang: "ko", dayjs: "ko" },
  "ms-MY": { label: "Bahasa Melayu", htmlLang: "ms", dayjs: "ms-my" }
};
