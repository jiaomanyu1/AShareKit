import { ConfigProvider } from "antd";
import enUSAntd from "antd/locale/en_US";
import zhCNAntd from "antd/locale/zh_CN";
import dayjs from "dayjs";
import "dayjs/locale/en";
import "dayjs/locale/zh-cn";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppLocale } from "./types";
import { createTranslator, type TranslateFn } from "./translate";

type I18nContextValue = {
  locale: AppLocale;
  setLocale: (next: AppLocale) => Promise<void>;
  t: TranslateFn;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>("zh-CN");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setReady(true);
    }, 3000);
    (window.asharekit?.getSettings?.() ?? Promise.resolve({ ok: false }))
      .then((res: any) => {
        if (cancelled || !res?.ok) return;
        if (res.locale === "en-US" || res.locale === "zh-CN") {
          setLocaleState(res.locale);
        }
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === "en-US" ? "en" : "zh-CN";
    dayjs.locale(locale === "en-US" ? "en" : "zh-cn");
  }, [locale]);

  const setLocale = useCallback(async (next: AppLocale) => {
    setLocaleState(next);
    await window.asharekit.saveSettings({ locale: next });
  }, []);

  const t = useMemo(() => createTranslator(locale), [locale]);

  const antdLocale = locale === "en-US" ? enUSAntd : zhCNAntd;

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return (
    <I18nContext.Provider value={value}>
      <ConfigProvider
        locale={antdLocale}
        theme={{
          token: {
            colorPrimary: "#B8860B",
            colorBgBase: "#FAFAF8",
            colorTextBase: "#1A1A1A",
            borderRadius: 8,
            fontFamily: '"Source Sans 3", system-ui, sans-serif'
          }
        }}
      >
        {ready ? children : <div className="flex min-h-screen items-center justify-center text-muted-foreground">…</div>}
      </ConfigProvider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
