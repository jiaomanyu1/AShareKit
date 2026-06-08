import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Checkbox, Modal, Progress, Radio, Select, Space, Tooltip, Typography, message } from "antd";
import dayjs from "dayjs";
import type { BarType, DownloadPayload, DownloadStatus, TaskLogContext } from "./types/asharekit";
import BaostockScheduleAlert from "./components/BaostockScheduleAlert";
import DateDownloadSection from "./components/DateDownloadSection";
import SettingsModal from "./components/SettingsModal";
import SingleStockPicker from "./components/SingleStockPicker";
import WatchlistConfigModal, { type WatchlistGroup } from "./components/WatchlistConfigModal";
import { useI18n } from "./i18n/I18nProvider";
import type { TranslateFn } from "./i18n/translate";
import { isMinuteBarType } from "./utils/barType";
import {
  checkSpecifiedDateDownloadAvailable,
  formatCountdown,
  rangeIncludesToday
} from "./utils/baostockSchedule";
import {
  DOWNLOAD_MAX_AUTO_RETRY,
  DOWNLOAD_STALL_NO_PROGRESS_MS,
  DOWNLOAD_STALL_NO_STATUS_MS,
  downloadProgressFingerprint,
  type StallKind
} from "./utils/downloadStall";

const { Title, Text } = Typography;

const WATCHLIST_GROUPS_KEY = "asharekit.watchlist.groups";

type DownloadScope = "group" | "single";

const defaultGroups: WatchlistGroup[] = [{ id: "watchlist-1", name: "自选股", codes: [] }];

function formatProgressLine(
  t: TranslateFn,
  status: DownloadStatus | null,
  taskId: string,
  waitTicks: number
): string {
  if (!taskId) return t("progress.ready");
  if (!status) {
    if (waitTicks >= 15) return t("progress.taskStuck");
    return t("progress.taskCreated", { n: waitTicks });
  }
  const chunks = [status.message];
  if (status.total > 0) {
    chunks.push(
      t("progress.total", {
        done: status.processed,
        total: status.total,
        pct: Number(status.percent).toFixed(1)
      })
    );
  }
  if (status.paused) chunks.push(t("progress.paused"));
  if (!status.running && status.total > 0) {
    chunks.push(
      t("progress.summary", { ok: status.ok, skip: status.skip, fail: status.fail })
    );
    if (status.noDataDetails?.length) {
      const brief = status.noDataDetails
        .slice(0, 3)
        .map((d) => `${d.code}（${d.reason}）`)
        .join("；");
      const more =
        status.noDataDetails.length > 3
          ? t("progress.noDataMore", { count: status.noDataDetails.length })
          : "";
      chunks.push(t("progress.noDataBrief", { brief, more }));
    }
  }
  return chunks.join(" · ");
}

function App() {
  const { t } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState("baostock");
  const [testResult, setTestResult] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [category, setCategory] = useState("all");
  const [watchlistGroups, setWatchlistGroups] = useState<WatchlistGroup[]>(() => {
    const text = localStorage.getItem(WATCHLIST_GROUPS_KEY);
    if (!text) return defaultGroups;
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed) || parsed.length === 0) return defaultGroups;
      const groups = parsed
        .map((group: unknown) => {
          if (!group || typeof group !== "object") return null;
          const row = group as Record<string, unknown>;
          const id = String(row.id ?? "");
          const name = String(row.name ?? "");
          const codes = Array.isArray(row.codes) ? row.codes.map((c) => String(c)) : [];
          if (!id || !name) return null;
          return { id, name, codes: Array.from(new Set(codes)).sort((a, b) => a.localeCompare(b, "zh-Hans-CN")) };
        })
        .filter((group: WatchlistGroup | null): group is WatchlistGroup => Boolean(group));
      return groups.length > 0 ? groups : defaultGroups;
    } catch {
      return defaultGroups;
    }
  });
  const [dateMode, setDateMode] = useState<"single" | "range">("single");
  const [singleDate, setSingleDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [rangeStart, setRangeStart] = useState(() => dayjs().subtract(1, "year").format("YYYY-MM-DD"));
  const [rangeEnd, setRangeEnd] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [now, setNow] = useState(() => dayjs());
  const [autoOpenFolder, setAutoOpenFolder] = useState(true);
  const [barType, setBarType] = useState<BarType>("daily");
  const [downloadScope, setDownloadScope] = useState<DownloadScope>("group");
  const [singleStockCode, setSingleStockCode] = useState("");
  const [singleStockName, setSingleStockName] = useState("");
  const [taskId, setTaskId] = useState("");
  const [status, setStatus] = useState<DownloadStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [taskBusy, setTaskBusy] = useState(false);
  const [progressText, setProgressText] = useState("");
  const waitTicksRef = useRef(0);
  const [watchlistModalOpen, setWatchlistModalOpen] = useState(false);
  const [dataDir, setDataDir] = useState("");
  const [defaultDataDir, setDefaultDataDir] = useState("");
  const [dataDirIsDefault, setDataDirIsDefault] = useState(true);
  const [lastOutDir, setLastOutDir] = useState("");
  const openedFolderForTaskRef = useRef("");
  const notifiedNoDataForTaskRef = useRef("");
  const notifiedFailureForTaskRef = useRef("");
  const activeTaskIdRef = useRef("");
  const taskStartedAtRef = useRef(0);
  const hasStatusRef = useRef(false);
  const latestStatusRef = useRef<DownloadStatus | null>(null);
  const lastProgressAtRef = useRef(0);
  const lastProgressFingerprintRef = useRef("");
  const lastDownloadPayloadRef = useRef<DownloadPayload | null>(null);
  const downloadAutoRetryCountRef = useRef(0);
  const stallRecoveryRef = useRef(false);

  const [downloadTotal, setDownloadTotal] = useState(0);
  const [downloadTotalLoading, setDownloadTotalLoading] = useState(false);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [categoryCountsLoading, setCategoryCountsLoading] = useState(false);

  const taskRunning = Boolean(status?.running || taskBusy);

  const providers = useMemo(
    () => [
      { value: "baostock", labelKey: "provider.baostock" as const }
    ],
    []
  );

  const baseCategoryOptions = useMemo(
    () => [
      { value: "all", labelKey: "category.all" as const },
      { value: "mainboard", labelKey: "category.mainboard" as const },
      { value: "chinext", labelKey: "category.chinext" as const },
      { value: "star", labelKey: "category.star" as const }
    ],
    []
  );

  const barTypeOptions = useMemo(
    () =>
      (
        [
          ["daily", "barType.daily"],
          ["5m", "barType.m5"],
          ["15m", "barType.m15"],
          ["30m", "barType.m30"],
          ["60m", "barType.m60"]
        ] as const
      ).map(([value, key]) => ({ value: value as BarType, label: t(key) })),
    [t]
  );

  const selectedProvider = useMemo(
    () => providers.find((item) => item.value === provider),
    [provider, providers]
  );

  const categoryOptions = useMemo(
    () => [
      ...baseCategoryOptions.map((item) => {
        const count = categoryCounts[item.value];
        const label = t(item.labelKey);
        return {
          value: item.value,
          label: count !== undefined ? `${label}（${count}）` : label
        };
      }),
      ...watchlistGroups.map((group) => ({ 
        value: `watchlist:${group.id}`, 
        label: `${group.name}（${group.codes.length}）` 
      }))
    ],
    [watchlistGroups, baseCategoryOptions, t, categoryCounts]
  );

  const categoryLabel = useMemo(() => {
    return categoryOptions.find((item) => item.value === category)?.label ?? category;
  }, [category, categoryOptions]);

  const effectiveRange = useMemo<[string, string]>(() => {
    if (dateMode === "single") return [singleDate, singleDate];
    const start = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
    const end = rangeStart <= rangeEnd ? rangeEnd : rangeStart;
    return [start, end];
  }, [dateMode, singleDate, rangeStart, rangeEnd]);

  const downloadAvailability = useMemo(() => {
    if (provider !== "baostock") {
      return { available: true, reason: "" };
    }
    return checkSpecifiedDateDownloadAvailable(barType, effectiveRange[0], effectiveRange[1], now);
  }, [provider, barType, effectiveRange, now]);

  const downloadButtonDisabled = taskRunning || (provider === "baostock" && !downloadAvailability.available);

  const formatAvailabilityHint = (availability: typeof downloadAvailability) => {
    if (availability.available) return "";
    const extra = availability.nextAvailableAt
      ? `（${formatCountdown(availability.nextAvailableAt, now)}）`
      : "";
    return `${availability.reason}${extra}`;
  };

  const downloadDisabledHint = useMemo(
    () => formatAvailabilityHint(downloadAvailability),
    [downloadAvailability, now]
  );

  const selectedRangeIncludesToday = useMemo(
    () => rangeIncludesToday(effectiveRange[0], effectiveRange[1], now),
    [effectiveRange, now]
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(dayjs()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setProgressText((prev) => (prev ? prev : t("progress.ready")));
  }, [t]);

  const tryOpenCompletedFolder = useCallback(
    (s: DownloadStatus, id: string) => {
      if (!id || id !== activeTaskIdRef.current) return;
      if (!autoOpenFolder || !s.outDir || openedFolderForTaskRef.current === id) return;
      if (!s.message.includes("任务完成")) return;
      openedFolderForTaskRef.current = id;
      void window.asharekit.openFolder(s.outDir).then((res) => {
        if (res?.ok) message.success(t("message.downloadDoneOpen"));
      });
    },
    [autoOpenFolder, t]
  );

  const tryNotifyNoData = useCallback(
    (s: DownloadStatus, id: string) => {
      if (!id || id !== activeTaskIdRef.current) return;
      if (s.running || !s.noDataDetails?.length || notifiedNoDataForTaskRef.current === id) return;
      notifiedNoDataForTaskRef.current = id;
      const lines = s.noDataDetails.map((d) => `${d.code}：${d.reason}`).join("；");
      message.warning({
        content: t("message.noDataCsv", { count: s.noDataDetails.length, lines }),
        duration: 12
      });
    },
    [t]
  );

  const tryNotifyFailure = useCallback(
    (s: DownloadStatus, id: string) => {
      if (!id || id !== activeTaskIdRef.current) return;
      if (s.running || notifiedFailureForTaskRef.current === id) return;
      const taskFailed = s.message.startsWith("任务失败");
      const hasFailures = s.fail > 0 || taskFailed;
      if (!hasFailures) return;
      const reason = (s.failReason || s.message).trim();
      if (!reason) return;
      notifiedFailureForTaskRef.current = id;
      Modal.error({
        title: taskFailed ? t("message.taskFailedTitle") : t("message.downloadFailedTitle"),
        content: reason,
        width: 560
      });
    },
    [t]
  );

  const resetStallWatch = useCallback(() => {
    const now = Date.now();
    taskStartedAtRef.current = now;
    lastProgressAtRef.current = now;
    lastProgressFingerprintRef.current = "";
    hasStatusRef.current = false;
    latestStatusRef.current = null;
  }, []);

  const touchProgressFingerprint = useCallback((s: DownloadStatus) => {
    const fp = downloadProgressFingerprint(s);
    if (fp !== lastProgressFingerprintRef.current) {
      lastProgressFingerprintRef.current = fp;
      lastProgressAtRef.current = Date.now();
    }
  }, []);

  const pollStatus = useCallback(async (activeId?: string) => {
    const id = activeId || taskId;
    if (!id) return;
    const s = await window.asharekit.getStatus(id);
    if (!s) {
      waitTicksRef.current += 1;
      setProgressText(formatProgressLine(t, null, id, waitTicksRef.current));
      return;
    }
    waitTicksRef.current = 0;
    hasStatusRef.current = true;
    latestStatusRef.current = s;
    touchProgressFingerprint(s);
    setStatus(s);
    setProgressText(formatProgressLine(t, s, id, 0));
    if (s.outDir) setLastOutDir(s.outDir);
    if (!s.running) {
      setTaskBusy(false);
      setLoading(false);
      tryNotifyFailure(s, id);
      tryNotifyNoData(s, id);
      tryOpenCompletedFolder(s, id);
    }
  }, [taskId, touchProgressFingerprint, tryOpenCompletedFolder, tryNotifyNoData, tryNotifyFailure, t]);

  useEffect(() => {
    if (!taskId) {
      waitTicksRef.current = 0;
      return;
    }
    void pollStatus();
    const timer = window.setInterval(() => {
      void pollStatus();
    }, 400);
    return () => window.clearInterval(timer);
  }, [taskId, pollStatus]);

  useEffect(() => {
    localStorage.setItem(WATCHLIST_GROUPS_KEY, JSON.stringify(watchlistGroups));
  }, [watchlistGroups]);

  useEffect(() => {
    let cancelled = false;
    setCategoryCountsLoading(true);

    const fetchCategoryCounts = async () => {
      const counts: Record<string, number> = {};
      for (const cat of baseCategoryOptions) {
        try {
          const res = await window.asharekit.listStocks({
            provider,
            category: cat.value,
            query: "",
            page: 1,
            pageSize: 1
          });
          if (!cancelled && res?.ok) {
            counts[cat.value] = res.total ?? 0;
          }
        } catch {
          // 忽略单个分类的错误
        }
      }
      if (!cancelled) {
        setCategoryCounts(counts);
        setCategoryCountsLoading(false);
      }
    };

    void fetchCategoryCounts();

    return () => {
      cancelled = true;
    };
  }, [provider, baseCategoryOptions]);

  useEffect(() => {
    let cancelled = false;
    window.asharekit
      .getSettings()
      .then((res) => {
        if (cancelled) return;
        if (res?.ok) {
          setDataDir(res.dataDir || "");
          setDefaultDataDir(res.defaultDataDir || res.dataDir || "");
          setDataDirIsDefault(res.dataDirIsDefault !== false);
          if (typeof res.autoOpenFolder === "boolean") setAutoOpenFolder(res.autoOpenFolder);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDataDir("");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedWatchlistCodes = useMemo(() => {
    if (!category.startsWith("watchlist:")) return [];
    const groupId = category.slice("watchlist:".length);
    return watchlistGroups.find((group) => group.id === groupId)?.codes ?? [];
  }, [category, watchlistGroups]);

  useEffect(() => {
    if (downloadScope === "single") {
      setDownloadTotal(singleStockCode ? 1 : 0);
      setDownloadTotalLoading(false);
      return;
    }
    if (category.startsWith("watchlist:")) {
      setDownloadTotal(selectedWatchlistCodes.length);
      setDownloadTotalLoading(false);
      return;
    }

    let cancelled = false;
    setDownloadTotalLoading(true);
    window.asharekit
      .listStocks({
        provider,
        category,
        query: "",
        page: 1,
        pageSize: 1
      })
      .then((res) => {
        if (cancelled) return;
        if (res?.ok) setDownloadTotal(res.total ?? 0);
        else setDownloadTotal(0);
      })
      .catch(() => {
        if (cancelled) return;
        setDownloadTotal(0);
      })
      .finally(() => {
        if (cancelled) return;
        setDownloadTotalLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [category, provider, selectedWatchlistCodes.length, downloadScope, singleStockCode]);

  const resolveGroupName = () => {
    if (downloadScope === "single") {
      const label = singleStockName || singleStockCode || t("logContext.singlePrefix");
      return `${t("logContext.singlePrefix")}_${label}`.slice(0, 36);
    }
    return categoryLabel;
  };

  const resolveCustomCodes = () => {
    if (downloadScope === "single") return singleStockCode ? [singleStockCode] : [];
    if (category.startsWith("watchlist:")) return selectedWatchlistCodes;
    return [];
  };

  const buildDownloadMeta = (payload: DownloadPayload): DownloadPayload => {
    const isSingle = downloadScope === "single";
    const isWatchlist = category.startsWith("watchlist:");
    const watchlistGroup = isWatchlist
      ? watchlistGroups.find((g) => g.id === category.slice("watchlist:".length))
      : undefined;
    const barTypeLabel = barTypeOptions.find((o) => o.value === barType)?.label ?? barType;
    const providerLabel = selectedProvider ? t(selectedProvider.labelKey) : provider;
    const logContext: TaskLogContext = {
      downloadScope,
      dateMode,
      categoryLabel: isSingle ? t("logContext.singleStock") : categoryLabel,
      categoryValue: isSingle ? "single" : category,
      providerLabel,
      barTypeLabel,
      autoOpenFolder,
      dataDir: dataDir || defaultDataDir,
      ...(isSingle && singleStockCode
        ? { singleStock: { code: singleStockCode, name: singleStockName || singleStockCode } }
        : {}),
      ...(watchlistGroup
        ? {
            watchlistGroup: {
              id: watchlistGroup.id,
              name: watchlistGroup.name,
              codes: [...watchlistGroup.codes]
            }
          }
        : {})
    };
    return {
      ...payload,
      category: isSingle || isWatchlist ? "custom" : category,
      customCodes: resolveCustomCodes(),
      groupName: resolveGroupName(),
      stockCount: downloadTotal,
      barType,
      startDate: payload.startDate ?? effectiveRange[0],
      endDate: payload.endDate ?? effectiveRange[1],
      logContext
    };
  };

  const executeDownload = useCallback(
    async (payload: DownloadPayload, options?: { autoRetry?: boolean }) => {
      if (downloadScope === "single") {
        if (!singleStockCode) {
          message.warning(t("message.pickStock"));
          return;
        }
      } else if (category.startsWith("watchlist:") && selectedWatchlistCodes.length === 0) {
        message.warning(t("message.watchlistEmpty"));
        return;
      }
      if (isMinuteBarType(barType) && provider !== "baostock") {
        message.warning(t("message.minuteOnlyBaostock"));
        return;
      }
      if (provider === "baostock") {
        const start = payload.startDate ?? effectiveRange[0];
        const end = payload.endDate ?? effectiveRange[1];
        const availability = checkSpecifiedDateDownloadAvailable(barType, start, end, now);
        if (!availability.available) {
          const hint = formatAvailabilityHint(availability);
          message.warning(hint || availability.reason, 8);
          return;
        }
      }
      if (!options?.autoRetry && taskRunning) {
        message.info(t("message.taskRunning"));
        return;
      }

      const meta =
        options?.autoRetry && lastDownloadPayloadRef.current
          ? lastDownloadPayloadRef.current
          : buildDownloadMeta(payload);
      lastDownloadPayloadRef.current = meta;
      if (!options?.autoRetry) {
        downloadAutoRetryCountRef.current = 0;
      }

      setLoading(true);
      setTaskBusy(true);
      setStatus(null);
      activeTaskIdRef.current = "";
      setTaskId("");
      waitTicksRef.current = 0;
      resetStallWatch();
      notifiedFailureForTaskRef.current = "";
      notifiedNoDataForTaskRef.current = "";
      openedFolderForTaskRef.current = "";
      setProgressText(
        options?.autoRetry ? t("message.downloadStallRetryStarted") : t("progress.submitting")
      );

      try {
        const result = await window.asharekit.runDownload(meta);
        if (!result.ok) {
          message.error(result.message);
          setProgressText(result.message);
          setTaskBusy(false);
          setLoading(false);
          return;
        }
        const nextTaskId = result.taskId ?? "";
        if (result.outDir) setLastOutDir(result.outDir);
        activeTaskIdRef.current = nextTaskId;
        setTaskId(nextTaskId);
        resetStallWatch();
        if (!options?.autoRetry) {
          message.success(
            result.outDir
              ? t("message.taskStartedOut", { path: result.outDir })
              : t("message.taskStarted")
          );
        }
        setProgressText(formatProgressLine(t, null, nextTaskId, 0));
        await pollStatus(nextTaskId);
      } catch (error) {
        const msg = t("message.taskFailed", { error: String(error) });
        message.error(msg);
        setProgressText(msg);
        setTaskBusy(false);
        setLoading(false);
      }
    },
    [
      barType,
      category,
      categoryLabel,
      dataDir,
      dateMode,
      defaultDataDir,
      downloadScope,
      downloadTotal,
      effectiveRange,
      formatAvailabilityHint,
      now,
      pollStatus,
      provider,
      resetStallWatch,
      selectedProvider,
      selectedWatchlistCodes,
      singleStockCode,
      singleStockName,
      t,
      taskRunning,
      watchlistGroups,
      autoOpenFolder,
      barTypeOptions
    ]
  );

  const handleStallRecovery = useCallback(
    async (kind: StallKind) => {
      if (stallRecoveryRef.current) return;
      stallRecoveryRef.current = true;

      const stalledTaskId = activeTaskIdRef.current;
      const payload = lastDownloadPayloadRef.current;
      const progressHint =
        kind === "no_status" ? t("progress.stallNoStatus") : t("progress.stallNoProgress");
      setProgressText(progressHint);

      if (stalledTaskId) {
        try {
          await window.asharekit.stopTask(stalledTaskId);
        } catch {
          /* ignore stop errors */
        }
      }

      activeTaskIdRef.current = "";
      setTaskId("");
      setStatus(null);
      waitTicksRef.current = 0;
      resetStallWatch();

      if (downloadAutoRetryCountRef.current < DOWNLOAD_MAX_AUTO_RETRY && payload) {
        downloadAutoRetryCountRef.current += 1;
        message.warning(progressHint, 6);
        stallRecoveryRef.current = false;
        await new Promise((resolve) => window.setTimeout(resolve, 800));
        await executeDownload(payload, { autoRetry: true });
        return;
      }

      setTaskBusy(false);
      setLoading(false);
      setProgressText(t("message.downloadStallGiveUp"));
      const providerLabel = selectedProvider ? t(selectedProvider.labelKey) : provider;
      const altProvider =
        provider === "baostock"
          ? t("provider.akshare")
          : t("provider.baostock");
      Modal.warning({
        title: t("message.downloadStallFailedTitle"),
        content: t("message.downloadStallFailedBody", {
          provider: providerLabel,
          alt: altProvider
        }),
        width: 520
      });
      stallRecoveryRef.current = false;
    },
    [executeDownload, provider, resetStallWatch, selectedProvider, t]
  );

  useEffect(() => {
    if (!taskId || !taskBusy) return;

    const checkStall = () => {
      if (stallRecoveryRef.current) return;
      const nowMs = Date.now();

      if (!hasStatusRef.current) {
        if (nowMs - taskStartedAtRef.current >= DOWNLOAD_STALL_NO_STATUS_MS) {
          void handleStallRecovery("no_status");
        }
        return;
      }

      const live = latestStatusRef.current;
      if (live?.running && !live.paused) {
        if (nowMs - lastProgressAtRef.current >= DOWNLOAD_STALL_NO_PROGRESS_MS) {
          void handleStallRecovery("no_progress");
        }
      }
    };

    const timer = window.setInterval(checkStall, 5000);
    return () => window.clearInterval(timer);
  }, [taskId, taskBusy, handleStallRecovery]);

  const runTask = (payload: DownloadPayload) => executeDownload(payload);

  return (
    <div className="paper-overlay min-h-screen px-6 py-10 md:px-10">
      <main className="mx-auto max-w-5xl">
        <section className="mb-8 border-b border-border pb-8">
          <div className="mb-6 flex items-center gap-4">
            <span className="h-px flex-1 bg-border" />
            <span className="section-label">{t("app.brand")}</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div>
            <Title className="!mb-2 !font-serifDisplay !text-5xl !font-medium !tracking-[-0.02em]">
              {t("app.title")}
            </Title>
            <Text className="!text-base !leading-8 !text-muted-foreground">{t("app.subtitle")}</Text>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-[1.3fr_0.7fr]">
          <Card className="rounded-lg border border-border shadow-serifSm">
            <Space direction="vertical" size={16} className="w-full">
              <div>
                <div className="section-label mb-2">{t("provider.section")}</div>
                <div className="flex gap-2">
                  <Select
                    value={provider}
                    className="flex-1"
                    size="large"
                    onChange={(value) => { setProvider(value); setTestResult("idle"); }}
                    options={providers.map((item) => ({
                      value: item.value,
                      label: `${t(item.labelKey)} · ${t("common.available")}`
                    }))}
                  />
                  <Button
                    size="large"
                    loading={testResult === "testing"}
                    danger={testResult === "fail"}
                    type={testResult === "ok" ? "primary" : "default"}
                    icon={
                      testResult === "ok" ? <span style={{ color: "#52c41a" }}>✓</span>
                    : testResult === "fail" ? <span>✗</span>
                    : null}
                    onClick={async () => {
                      setTestResult("testing");
                      try {
                        const res = await window.asharekit.testProviderConnection({ provider });
                        setTestResult(res.ok ? "ok" : "fail");
                        if (res.ok) message.success(res.message);
                        else message.error(res.message);
                      } catch (err: any) {
                        setTestResult("fail");
                        message.error(String(err?.message || err));
                      }
                    }}
                  >
                    {testResult === "ok" ? "已连接" : testResult === "fail" ? "连接失败" : t("provider.test")}
                  </Button>
                </div>
              </div>

              <DateDownloadSection
                mode={dateMode}
                onModeChange={setDateMode}
                singleDate={singleDate}
                onSingleDateChange={setSingleDate}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                onRangeStartChange={setRangeStart}
                onRangeEndChange={setRangeEnd}
                barType={barType}
                adjustQuickPickForTodayAvailability={provider === "baostock"}
              />

              <div>
                <div className="section-label mb-2">{t("barType.section")}</div>
                <Select
                  value={barType}
                  className="w-full"
                  size="large"
                  onChange={(value) => setBarType(value)}
                  options={barTypeOptions}
                />
              </div>

              <div>
                <div className="section-label mb-2">{t("scope.section")}</div>
                <Radio.Group
                  value={downloadScope}
                  onChange={(e) => setDownloadScope(e.target.value as DownloadScope)}
                  optionType="button"
                  buttonStyle="solid"
                  className="mb-3"
                  options={[
                    { label: t("scope.group"), value: "group" },
                    { label: t("scope.single"), value: "single" }
                  ]}
                />
                {downloadScope === "single" ? (
                  <SingleStockPicker
                    provider={provider}
                    value={singleStockCode}
                    stockName={singleStockName}
                    onChange={(code, name) => {
                      setSingleStockCode(code);
                      setSingleStockName(name);
                    }}
                  />
                ) : (
                  <div>
                    <div className="section-label mb-2">{t("scope.categorySection")}</div>
                    <Select
                      value={category}
                      className="w-full"
                      size="large"
                      onChange={(value) => setCategory(value)}
                      options={categoryOptions}
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Tooltip
                  title={downloadButtonDisabled && downloadDisabledHint ? downloadDisabledHint : undefined}
                >
                  <span className="inline-block w-full sm:col-span-2">
                    <Button
                      type="primary"
                      size="large"
                      loading={loading}
                      className="min-h-[44px] w-full tracking-[0.05em]"
                      disabled={downloadButtonDisabled || (loading && !status?.paused)}
                      onClick={() =>
                        runTask({
                          provider,
                          startDate: effectiveRange[0],
                          endDate: effectiveRange[1]
                        })
                      }
                    >
                      {t("download.start")}
                    </Button>
                  </span>
                </Tooltip>
                {provider === "baostock" && selectedRangeIncludesToday && (
                  <Text
                    type={downloadAvailability.available ? "secondary" : "warning"}
                    className="sm:col-span-2 text-xs"
                  >
                    {downloadAvailability.available
                      ? t("download.todayAvailable", {
                          reason: downloadAvailability.reason || ""
                        })
                      : downloadDisabledHint || t("download.includesTodayWait")}
                  </Text>
                )}
                <Button
                  size="large"
                  disabled={loading}
                  onClick={() => {
                    if (lastOutDir) {
                      void window.asharekit.openFolder(lastOutDir);
                      return;
                    }
                    void window.asharekit.openDataDir();
                  }}
                >
                  {lastOutDir ? t("download.openLastFolder") : t("download.openDataRoot")}
                </Button>
                <Button
                  size="large"
                  disabled={!status?.running || !!status?.paused}
                  onClick={async () => {
                    await window.asharekit.pauseTask(taskId);
                    message.info(t("message.paused"));
                  }}
                >
                  {t("download.pause")}
                </Button>
                <Button
                  size="large"
                  disabled={!status?.paused}
                  onClick={async () => {
                    await window.asharekit.resumeTask(taskId);
                    message.success(t("message.resumed"));
                  }}
                >
                  {t("download.resume")}
                </Button>
                <Button
                  danger
                  size="large"
                  disabled={!status?.running}
                  onClick={async () => {
                    await window.asharekit.stopTask(taskId);
                    message.warning(t("message.stopped"));
                  }}
                >
                  {t("download.stop")}
                </Button>
              </div>

              <div className="rounded-lg border border-border bg-muted p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="section-label mb-2">{t("download.countSection")}</div>
                    <Text type="secondary">
                      {downloadTotalLoading
                        ? t("common.calculating")
                        : t("download.stockCount", { count: downloadTotal })}
                    </Text>
                    <Text type="secondary" className="mt-2 block break-all">
                      {t("download.dataRoot", { path: dataDir || defaultDataDir || t("common.notSet") })}
                    </Text>
                    {lastOutDir ? (
                      <Text type="secondary" className="mt-1 block break-all">
                        {t("download.lastOutput", { path: lastOutDir })}
                      </Text>
                    ) : null}
                  </div>
                  <Space direction="vertical" size={8} className="shrink-0">
                    <Button onClick={() => setWatchlistModalOpen(true)}>
                      {t("download.watchlistConfig")}
                    </Button>
                    <Button onClick={() => setSettingsOpen(true)}>
                      {t("common.settings")}
                    </Button>
                  </Space>
                </div>

                {downloadScope === "group" && category.startsWith("watchlist:") && (
                  <Text type="secondary" className="mt-2 block">
                    {t("download.groupStockCount", { count: selectedWatchlistCodes.length })}
                  </Text>
                )}
                {downloadScope === "single" && singleStockCode && (
                  <Text type="secondary" className="mt-2 block">
                    {t("download.singleMode", { name: singleStockName || singleStockCode })}
                  </Text>
                )}
              </div>

            </Space>
          </Card>

          <Card className="rounded-lg border border-border bg-card shadow-serifSm">
            <Space direction="vertical" className="w-full" size={14}>
              <div className="section-label">{t("task.section")}</div>
              <Progress
                percent={
                  status?.total
                    ? status.percent
                    : taskRunning
                      ? Math.min(12, 4 + waitTicksRef.current)
                      : 0
                }
                showInfo
                status={
                  status?.running || taskBusy
                    ? "active"
                    : status && !status.running && status.fail > 0
                      ? "exception"
                      : "normal"
                }
              />
              <div
                className={`rounded-md border px-3 py-2 text-sm ${
                  status && !status.running && status.fail > 0
                    ? "border-amber-200 bg-amber-50"
                    : "border-blue-200 bg-blue-50"
                }`}
              >
                <div>{progressText}</div>
                {status?.total ? (
                  <Text type="secondary" className="mt-1 block text-xs">
                    {t("task.phase", {
                      phase: status.running
                        ? status.paused
                          ? t("task.phasePaused")
                          : t("task.phaseRunning")
                        : t("task.phaseDone"),
                      dir: status.outDir || lastOutDir || t("task.folderCreating")
                    })}
                  </Text>
                ) : taskRunning ? (
                  <Text type="secondary" className="mt-1 block text-xs">
                    {t("task.waitingProgress")}
                  </Text>
                ) : null}
              </div>
              <Text>
                {t("task.processed", { done: status?.processed ?? 0, total: status?.total ?? 0 })}
              </Text>
              <Text>
                {t("task.result", {
                  ok: status?.ok ?? 0,
                  skip: status?.skip ?? 0,
                  fail: status?.fail ?? 0
                })}
              </Text>
              {!status?.running && status?.noDataDetails?.length ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  <div className="font-medium">{t("task.noDataTitle")}</div>
                  <ul className="mb-0 mt-1 list-disc pl-4">
                    {status.noDataDetails.map((d) => (
                      <li key={d.code}>
                        {d.code}：{d.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Checkbox
                checked={autoOpenFolder}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoOpenFolder(next);
                  void window.asharekit.saveSettings({ autoOpenFolder: next });
                }}
              >
                {t("task.autoOpen")}
              </Checkbox>
              <Button
                className="w-full"
                onClick={async () => {
                  const logPath = await window.asharekit.exportLog();
                  message.success(t("message.logExported", { path: logPath }));
                }}
              >
                {t("task.exportLog")}
              </Button>
              <Text type="secondary">
                {t("task.currentProvider", {
                  name: selectedProvider ? t(selectedProvider.labelKey) : provider
                })}
              </Text>
              {provider === "baostock" && <BaostockScheduleAlert />}
            </Space>
          </Card>
        </section>
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        dataDir={dataDir}
        defaultDataDir={defaultDataDir}
        dataDirIsDefault={dataDirIsDefault}
        autoOpenFolder={autoOpenFolder}
        onAutoOpenFolderChange={setAutoOpenFolder}
        onDataDirChange={(dir, isDefault) => {
          setDataDir(dir);
          setDataDirIsDefault(isDefault);
        }}
      />

      <WatchlistConfigModal
        open={watchlistModalOpen}
        onClose={() => setWatchlistModalOpen(false)}
        provider={provider}
        groups={watchlistGroups}
        setGroups={setWatchlistGroups}
        activeGroupId={category.startsWith("watchlist:") ? category.slice("watchlist:".length) : watchlistGroups[0]?.id}
        onSwitchGroup={(groupId) => setCategory(`watchlist:${groupId}`)}
      />
    </div>
  );
}

export default App;
