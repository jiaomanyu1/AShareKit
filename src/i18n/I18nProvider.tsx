import ConfigProvider from "antd/es/config-provider";
import type { Locale } from "antd/es/locale";
import dayjs from "dayjs";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { LOCALE_META } from "./localeMeta";
import { ANTD_LOCALE_LOADERS, DAYJS_LOCALE_LOADERS } from "./localeRuntimes";
import { createTranslator, loadExtraTranslations, type TranslateFn } from "./translate";
import { isAppLocale, type AppLocale } from "./types";

type I18nContextValue = {
  locale: AppLocale;
  setLocale: (next: AppLocale) => Promise<void>;
  t: TranslateFn;
};

const I18nContext = createContext<I18nContextValue | null>(null);
const LOCALE_STORAGE_KEY = "asharekit.locale";

function readCachedLocale(): AppLocale {
  try {
    const cached = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isAppLocale(cached) ? cached : "zh-CN";
  } catch {
    return "zh-CN";
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(readCachedLocale);
  const [antdLocale, setAntdLocale] = useState<Locale | null>(null);
  const [translationsReady, setTranslationsReady] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (window.asharekit?.getSettings?.() ?? Promise.resolve({ ok: false }))
      .then((res: any) => {
        if (cancelled || !res?.ok) return;
        if (isAppLocale(res.locale)) {
          setLocaleState(res.locale);
          try {
            window.localStorage.setItem(LOCALE_STORAGE_KEY, res.locale);
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const meta = LOCALE_META[locale];
    document.documentElement.lang = meta.htmlLang;
    document.documentElement.dir = meta.rtl ? "rtl" : "ltr";
    setAntdLocale(null);
    loadExtraTranslations(locale).finally(() => {
      if (!cancelled) setTranslationsReady((v) => v + 1);
    });
    Promise.all([DAYJS_LOCALE_LOADERS[locale](), ANTD_LOCALE_LOADERS[locale]()])
      .then(([, antdModule]) => {
        if (cancelled) return;
        dayjs.locale(meta.dayjs);
        setAntdLocale(antdModule.default);
      })
      .catch(() => {
        if (cancelled) return;
        dayjs.locale("en");
        setAntdLocale(null);
      });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const setLocale = useCallback(async (next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    try {
      await window.asharekit.saveSettings({ locale: next });
    } catch {
      // UI still switches even if the local server is not ready yet
    }
  }, []);

  const t = useMemo(() => createTranslator(locale), [locale, translationsReady]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return (
    <I18nContext.Provider value={value}>
      <ConfigProvider
        locale={antdLocale ?? undefined}
        theme={{
          token: {
            colorPrimary: "#B8860B",
            colorInfo: "#B8860B",
            colorSuccess: "#15803D",
            colorWarning: "#B45309",
            colorError: "#B42318",
            colorBgBase: "#FAFAF8",
            colorTextBase: "#1A1A1A",
            colorBorder: "#E8E4DF",
            borderRadius: 8,
            fontFamily: 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif'
          }
        }}
      >
        {children}
      </ConfigProvider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
