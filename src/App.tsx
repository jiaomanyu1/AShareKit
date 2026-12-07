import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import CheckCircleOutlined from "@ant-design/icons/CheckCircleOutlined";
import ApiOutlined from "@ant-design/icons/ApiOutlined";
import DatabaseOutlined from "@ant-design/icons/DatabaseOutlined";
import DownloadOutlined from "@ant-design/icons/DownloadOutlined";
import FolderOpenOutlined from "@ant-design/icons/FolderOpenOutlined";
import GlobalOutlined from "@ant-design/icons/GlobalOutlined";
import HistoryOutlined from "@ant-design/icons/HistoryOutlined";
import LinkOutlined from "@ant-design/icons/LinkOutlined";
import PauseCircleOutlined from "@ant-design/icons/PauseCircleOutlined";
import PlayCircleOutlined from "@ant-design/icons/PlayCircleOutlined";
import SettingOutlined from "@ant-design/icons/SettingOutlined";
import StopOutlined from "@ant-design/icons/StopOutlined";
import Button from "antd/es/button";
import Dropdown from "antd/es/dropdown";
import message from "antd/es/message";
import notification from "antd/es/notification";
import Select from "antd/es/select";
import dayjs from "dayjs";
import type {
  BarType,
  DownloadPayload,
  DownloadStatus,
  NoDataDetail,
  TaskLogContext
} from "./types/asharekit";
import type { WatchlistGroup } from "./components/WatchlistConfigModal";
import ChoiceButtons from "./components/ChoiceButtons";
import { useI18n } from "./i18n/I18nProvider";
import { LOCALE_META } from "./i18n/localeMeta";
import type { TranslateFn } from "./i18n/translate";
import type { AppLocale } from "./i18n/types";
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

const DateDownloadSection = lazy(() => import("./components/DateDownloadSection"));
const SettingsModal = lazy(() => import("./components/SettingsModal"));
const SingleStockPicker = lazy(() => import("./components/SingleStockPicker"));
const TaskManagerModal = lazy(() => import("./components/TaskManagerModal"));
const WatchlistConfigModal = lazy(() => import("./components/WatchlistConfigModal"));

const WATCHLIST_GROUPS_KEY = "asharekit.watchlist.groups";

type DownloadScope = "group" | "single";

function formatNoDataReason(t: TranslateFn, detail: NoDataDetail): string {
  const reason = String(detail.reason || "").trim();
  if (
    /^Security was not listed on the end date or has been delisted$/i.test(reason)
  ) {
    return t("message.noDataReasonDelisted");
  }

  const singleDay = reason.match(
    /^No .+ data for (\d{4}-\d{2}-\d{2}) \(possibly suspended or non-trading day\)$/i
  );
  if (singleDay) {
    return t("message.noDataReasonSingle", { date: singleDay[1] });
  }

  const dateRange = reason.match(
    /^No .+ data for (\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2}) \(possibly suspended or no trades\)$/i
  );
  if (dateRange) {
    return t("message.noDataReasonRange", {
      start: dateRange[1],
      end: dateRange[2]
    });
  }

  return reason;
}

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
    const noDataDetails = status.noDataDetails ?? [];
    if (noDataDetails.length) {
      const brief = noDataDetails
        .slice(0, 3)
        .map((detail) => `${detail.code} (${formatNoDataReason(t, detail)})`)
        .join(", ");
      const noDataCount = status.noDataCount ?? noDataDetails.length;
      const more =
        noDataCount > 3
          ? t("progress.noDataMore", { count: noDataCount })
          : "";
      chunks.push(t("progress.noDataBrief", { brief, more }));
    }
  }
  return chunks.join(" · ");
}

function App() {
  const { locale, setLocale, t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);
  const defaultGroups = useMemo<WatchlistGroup[]>(
    () => [{ id: "watchlist-1", name: t("watchlist.defaultName"), codes: [] }],
    [t]
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState("sina");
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
  const [taskListOpen, setTaskListOpen] = useState(false);

  const [downloadTotal, setDownloadTotal] = useState(0);
  const [downloadTotalLoading, setDownloadTotalLoading] = useState(false);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [categoryCountsLoading, setCategoryCountsLoading] = useState(false);

  useLayoutEffect(() => {
    const updateScale = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const { width, height } = stage.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      setStageScale(Math.min(width / 1280, height / 720));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  const taskRunning = Boolean(status?.running || taskBusy);

  const providers = useMemo(
    () => [
      { value: "sina", labelKey: "provider.sina" as const },
      { value: "baostock", labelKey: "provider.baostock" as const }
    ],
    []
  );

  const languageItems = useMemo(
    () =>
      (Object.keys(LOCALE_META) as AppLocale[]).map((value) => ({
        key: value,
        label: LOCALE_META[value].label
      })),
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
          label: count !== undefined ? `${label} (${count})` : label
        };
      }),
      ...watchlistGroups.map((group) => ({ 
        value: `watchlist:${group.id}`, 
        label: `${group.name} (${group.codes.length})` 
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
      return { available: true };
    }
    return checkSpecifiedDateDownloadAvailable(barType, effectiveRange[0], effectiveRange[1], now);
  }, [provider, barType, effectiveRange, now]);

  const downloadButtonDisabled = taskRunning || (provider === "baostock" && !downloadAvailability.available);

  const formatAvailabilityReason = useCallback(
    (availability: typeof downloadAvailability) => {
      if (!availability.reasonKey) return "";
      return t(availability.reasonKey, availability.reasonVars);
    },
    [t]
  );

  const formatAvailabilityHint = useCallback(
    (availability: typeof downloadAvailability) => {
      if (availability.available) return "";
      const base = formatAvailabilityReason(availability);
      const reason = t("baostock.rangeIncludesToday", { reason: base });
      const extra = availability.nextAvailableAt
        ? ` (${formatCountdown(availability.nextAvailableAt, now, t)})`
        : "";
      return `${reason}${extra}`;
    },
    [formatAvailabilityReason, now, t]
  );

  const downloadDisabledHint = useMemo(
    () => formatAvailabilityHint(downloadAvailability),
    [downloadAvailability, formatAvailabilityHint]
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
      if (!s.finished) return;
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
      const shown = s.noDataDetails.slice(0, 6);
      const count = s.noDataCount ?? s.noDataDetails.length;
      notification.warning({
        message: t("message.noDataCsv", { count }),
        description: (
          <div className="no-data-notification">
            <p>{t("message.noDataCsvIntro")}</p>
            <ul className="no-data-notification-list">
              {shown.map((detail) => (
                <li key={detail.code}>
                  <code>{detail.code}</code>
                  <span>{formatNoDataReason(t, detail)}</span>
                </li>
              ))}
            </ul>
            {count > shown.length ? (
              <p className="no-data-notification-more">
                {t("message.noDataCsvMore", { count: count - shown.length })}
              </p>
            ) : null}
            <div className="no-data-notification-causes">
              <strong>{t("message.noDataCsvCausesTitle")}</strong>
              <ul>
                <li>{t("message.noDataCsvCauseSuspended")}</li>
                <li>{t("message.noDataCsvCauseDelisted")}</li>
                <li>{t("message.noDataCsvCauseNotUpdated")}</li>
              </ul>
            </div>
            <p className="no-data-notification-advice">
              {t("message.noDataCsvAdvice")}
            </p>
          </div>
        ),
        duration: 20,
        placement: "topRight",
        className: "no-data-notification-toast"
      });
    },
    [t]
  );

  const tryNotifyFailure = useCallback(
    (s: DownloadStatus, id: string) => {
      if (!id || id !== activeTaskIdRef.current) return;
      if (s.running || notifiedFailureForTaskRef.current === id) return;
      const taskFailed = s.failed === true;
      const hasFailures = s.fail > 0 || taskFailed;
      if (!hasFailures) return;
      const reason = (s.failReason || s.message).trim();
      if (!reason) return;
      notifiedFailureForTaskRef.current = id;
      const title = taskFailed
        ? t("message.taskFailedTitle")
        : t("message.downloadFailedTitle");
      message.error({
        content: (
          <div>
            <div className="font-medium">{title}</div>
            <div className="mt-1 text-sm">{reason}</div>
          </div>
        ),
        duration: 8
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
    if (!id || id !== activeTaskIdRef.current) return;
    const s = await window.asharekit.getStatus(id);
    if (id !== activeTaskIdRef.current) return;
    if (!s || !("running" in s)) {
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
      if (activeTaskIdRef.current === id) setTaskId("");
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
    }, 1000);
    return () => window.clearInterval(timer);
  }, [taskId, pollStatus]);

  useEffect(() => {
    localStorage.setItem(WATCHLIST_GROUPS_KEY, JSON.stringify(watchlistGroups));
  }, [watchlistGroups]);

  useEffect(() => {
    let cancelled = false;
    setCategoryCountsLoading(true);

    const fetchCategoryCounts = async () => {
      try {
        const res = await window.asharekit.listCategoryCounts({ provider });
        if (!cancelled) {
          setCategoryCounts(res?.counts ?? {});
        }
      } catch {
        if (!cancelled) setCategoryCounts({});
      } finally {
        if (!cancelled) setCategoryCountsLoading(false);
      }
    };

    void fetchCategoryCounts();

    return () => {
      cancelled = true;
    };
  }, [provider]);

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
    if (categoryCounts[category] !== undefined) {
      setDownloadTotal(categoryCounts[category]);
      setDownloadTotalLoading(false);
      return;
    }
    if (categoryCountsLoading) {
      setDownloadTotal(0);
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
  }, [
    category,
    categoryCounts,
    categoryCountsLoading,
    provider,
    selectedWatchlistCodes.length,
    downloadScope,
    singleStockCode
  ]);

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
    const codeNameMap: Record<string, string> = {};
    if (isSingle && singleStockCode) {
      codeNameMap[singleStockCode] = singleStockName || singleStockCode;
    }
    return {
      ...payload,
      category: payload.customCodes?.length || isSingle || isWatchlist ? "custom" : category,
      customCodes: payload.customCodes?.length ? payload.customCodes : resolveCustomCodes(),
      codeNameMap,
      groupName: payload.customCodes?.length ? "log-retry" : resolveGroupName(),
      stockCount: payload.customCodes?.length || downloadTotal,
      barType,
      startDate: payload.startDate ?? effectiveRange[0],
      endDate: payload.endDate ?? effectiveRange[1],
      logContext
    };
  };

  const executeDownload = useCallback(
    async (payload: DownloadPayload, options?: { autoRetry?: boolean }) => {
      if (downloadScope === "single" && !payload.customCodes?.length) {
        if (!singleStockCode) {
          message.warning(t("message.pickStock"));
          return;
        }
      } else if (
        !payload.customCodes?.length &&
        category.startsWith("watchlist:") &&
        selectedWatchlistCodes.length === 0
      ) {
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
          message.warning(hint || formatAvailabilityReason(availability), 8);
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
      formatAvailabilityReason,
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
      message.warning({
        content: (
          <div>
            <div className="font-medium">{t("message.downloadStallFailedTitle")}</div>
            <div className="mt-1 text-sm">
              {t("message.downloadStallFailedBody", {
                provider: providerLabel
              })}
            </div>
          </div>
        ),
        duration: 8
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

  const handleTaskStarted = useCallback(
    async (result: { taskId: string; outDir?: string; count?: number }) => {
      setLoading(true);
      setTaskBusy(true);
      setStatus(null);
      activeTaskIdRef.current = result.taskId;
      setTaskId(result.taskId);
      waitTicksRef.current = 0;
      resetStallWatch();
      notifiedFailureForTaskRef.current = "";
      notifiedNoDataForTaskRef.current = "";
      openedFolderForTaskRef.current = "";
      if (result.outDir) setLastOutDir(result.outDir);
      setProgressText(formatProgressLine(t, null, result.taskId, 0));
      await pollStatus(result.taskId);
    },
    [pollStatus, resetStallWatch, t]
  );

  const progressPercent = status?.total ? status.percent : 0;
  const progressFailed = Boolean(
    status && !status.running && (status.fail > 0 || status.failed)
  );

  return (
    <div className="app-stage" ref={stageRef}>
      <div
        className="app-frame paper-overlay"
        style={{ transform: `scale(${stageScale})` }}
      >
        <header className="app-header">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              A
            </div>
            <div className="brand-copy">
              <div className="brand-line">
                <span className="brand-name">{t("app.brand")}</span>
                <span className="brand-separator">/</span>
                <span>{t("app.title")}</span>
              </div>
              <div className="brand-subtitle">{t("app.learningOnly")}</div>
            </div>
          </div>
          <div className="header-actions">
            <div className={`provider-pill ${testResult === "fail" ? "is-error" : ""}`}>
              <span className="provider-pill-dot" />
              {selectedProvider ? t(selectedProvider.labelKey) : provider}
            </div>
            <Button
              icon={<LinkOutlined />}
              className="header-game"
              aria-label={t("app.gamePage")}
              onClick={() => {
                void window.asharekit
                  .openGamePage()
                  .then((res) => {
                    if (!res.ok) {
                      message.error(res.message || t("app.gamePageOpenFailed"));
                    }
                  })
                  .catch((err: unknown) => {
                    message.error(
                      err instanceof Error
                        ? err.message
                        : t("app.gamePageOpenFailed")
                    );
                  });
              }}
            >
              {t("app.gamePage")}
            </Button>
            <Dropdown
              trigger={["click"]}
              placement="bottomRight"
              menu={{
                items: languageItems,
                selectedKeys: [locale],
                style: { maxHeight: 360, overflowY: "auto" },
                onClick: ({ key }) => {
                  void setLocale(key as AppLocale);
                }
              }}
            >
              <Button
                icon={<GlobalOutlined />}
                className="header-language"
                aria-label={t("settings.language")}
              >
                {LOCALE_META[locale].label}
              </Button>
            </Dropdown>
            <Button
              icon={<SettingOutlined />}
              className="header-settings"
              onClick={() => setSettingsOpen(true)}
            >
              {t("common.settings")}
            </Button>
          </div>
        </header>

        <main className="workspace">
          <section className="work-pane config-pane">
            <div className="pane-heading">
              <span className="pane-step">01</span>
              <div>
                <div className="pane-title">{t("layout.config")}</div>
                <div className="pane-subtitle">{t("layout.configHint")}</div>
              </div>
            </div>

            <div className="pane-content">
              <div className="form-block">
                <div className="field-label">{t("provider.section")}</div>
                <div className="provider-row">
                  <Select
                    value={provider}
                    onChange={(value) => {
                      setProvider(value);
                      setTestResult("idle");
                    }}
                    aria-label={t("provider.section")}
                    className="provider-select"
                    size="large"
                    options={providers.map((item) => ({
                      value: item.value,
                      label: (
                        <span className="provider-option-label">
                          <DatabaseOutlined />
                          <span>{`${t(item.labelKey)} · ${t("common.available")}`}</span>
                        </span>
                      )
                    }))}
                  />
                  <Button
                    className="connection-button"
                    size="large"
                    icon={<ApiOutlined />}
                    loading={testResult === "testing"}
                    danger={testResult === "fail"}
                    type={testResult === "ok" ? "primary" : "default"}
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
                    {testResult === "ok"
                      ? t("provider.testResultOk")
                      : testResult === "fail"
                        ? t("provider.testResultFail")
                        : t("provider.test")}
                  </Button>
                </div>
                {provider === "baostock" ? (
                  <div className="provider-rule-note">{t("provider.baostockRules")}</div>
                ) : provider === "sina" ? (
                  <div className="provider-rule-note">{t("provider.sinaRules")}</div>
                ) : null}
              </div>

              <Suspense
                fallback={
                  <div className="form-block form-loading" aria-busy="true">
                    {t("common.loading")}
                  </div>
                }
              >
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
                  now={now}
                />
              </Suspense>

              <div className="config-split">
                <div className="form-block">
                  <div className="field-label">{t("barType.section")}</div>
                  <ChoiceButtons<BarType>
                    className="choice-buttons--compact"
                    value={barType}
                    onChange={setBarType}
                    ariaLabel={t("barType.section")}
                    options={barTypeOptions.map((option) => ({
                      value: option.value,
                      label: option.label
                    }))}
                  />
                </div>
                <div className="form-block">
                  <div className="field-label">{t("scope.section")}</div>
                  <ChoiceButtons<DownloadScope>
                    className="choice-buttons--compact"
                    value={downloadScope}
                    onChange={setDownloadScope}
                    ariaLabel={t("scope.section")}
                    options={[
                      { label: t("scope.group"), value: "group" },
                      { label: t("scope.single"), value: "single" }
                    ]}
                  />
                </div>
              </div>

              {downloadScope === "single" ? (
                <Suspense fallback={null}>
                  <SingleStockPicker
                    provider={provider}
                    value={singleStockCode}
                    stockName={singleStockName}
                    onChange={(code, name) => {
                      setSingleStockCode(code);
                      setSingleStockName(name);
                    }}
                  />
                </Suspense>
              ) : (
                <div className="form-block">
                  <div className="field-title-row category-title-row">
                    <div className="field-label">{t("scope.categorySection")}</div>
                    <Button
                      className="watchlist-button watchlist-button--inline"
                      type="default"
                      icon={<HistoryOutlined />}
                      onClick={() => setWatchlistModalOpen(true)}
                    >
                      {t("download.watchlistConfig")}
                    </Button>
                  </div>
                  <ChoiceButtons<string>
                    className="choice-buttons--wrap"
                    value={category}
                    onChange={setCategory}
                    ariaLabel={t("scope.categorySection")}
                    options={categoryOptions.map((option) => ({
                      value: option.value,
                      label: option.label
                    }))}
                  />
                </div>
              )}
            </div>
          </section>

          <section className="work-pane launch-pane">
            <div className="pane-heading">
              <span className="pane-step">02</span>
              <div>
                <div className="pane-title">{t("layout.launch")}</div>
                <div className="pane-subtitle">{t("layout.launchHint")}</div>
              </div>
            </div>

            <div className="launch-summary">
              <div className="stock-count">
                <span className="stock-count-label">{t("download.countSection")}</span>
                <strong>
                  {downloadTotalLoading ? t("common.calculating") : downloadTotal.toLocaleString()}
                </strong>
              </div>
              <div className="summary-list">
                <div className="summary-row">
                  <span>{t("layout.source")}</span>
                  <strong>{selectedProvider ? t(selectedProvider.labelKey) : provider}</strong>
                </div>
                <div className="summary-row">
                  <span>{t("layout.date")}</span>
                  <strong>
                    {effectiveRange[0] === effectiveRange[1]
                      ? effectiveRange[0]
                      : `${effectiveRange[0]} → ${effectiveRange[1]}`}
                  </strong>
                </div>
                <div className="summary-row">
                  <span>{t("layout.selection")}</span>
                  <strong>
                    {downloadScope === "single"
                      ? singleStockName || singleStockCode || t("common.notSet")
                      : categoryLabel}
                  </strong>
                </div>
              </div>
              {downloadScope === "group" && category.startsWith("watchlist:") ? (
                <div className="summary-note">
                  {t("download.groupStockCount", { count: selectedWatchlistCodes.length })}
                </div>
              ) : downloadScope === "single" && singleStockCode ? (
                <div className="summary-note">
                  {t("download.singleMode", { name: singleStockName || singleStockCode })}
                </div>
              ) : (
                <div className="summary-note">{t("download.slowAdvice")}</div>
              )}
            </div>

            <div className="launch-actions">
              <span
                className="block w-full"
                title={downloadButtonDisabled && downloadDisabledHint ? downloadDisabledHint : undefined}
              >
                <Button
                  type="primary"
                  size="large"
                  loading={loading}
                  icon={<DownloadOutlined />}
                  className="primary-download-button"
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
              {provider === "baostock" && selectedRangeIncludesToday ? (
                <div className={`availability-note ${downloadAvailability.available ? "" : "is-warning"}`}>
                  {downloadAvailability.available
                    ? t("download.todayAvailable", {
                        reason: formatAvailabilityReason(downloadAvailability)
                      })
                    : downloadDisabledHint || t("download.includesTodayWait")}
                </div>
              ) : null}
              <Button
                size="large"
                icon={<FolderOpenOutlined />}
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
              <div className="task-control-grid">
                <Button
                  icon={<PauseCircleOutlined />}
                  disabled={!taskRunning || !status?.running || !!status?.paused}
                  onClick={async () => {
                    await window.asharekit.pauseTask(taskId || activeTaskIdRef.current);
                    message.info(t("message.paused"));
                  }}
                >
                  {t("download.pause")}
                </Button>
                <Button
                  icon={<PlayCircleOutlined />}
                  disabled={!status?.paused}
                  onClick={async () => {
                    await window.asharekit.resumeTask(taskId || activeTaskIdRef.current);
                    message.success(t("message.resumed"));
                  }}
                >
                  {t("download.resume")}
                </Button>
                <Button
                  danger
                  icon={<StopOutlined />}
                  disabled={!taskRunning || !(taskId || activeTaskIdRef.current)}
                  onClick={async () => {
                    const currentTaskId = taskId || activeTaskIdRef.current;
                    if (!currentTaskId) return;
                    const result = await window.asharekit.stopTask(currentTaskId);
                    await pollStatus(currentTaskId);
                    message.warning(
                      result.resumable
                        ? t("message.stoppedResumable")
                        : t("message.stopped")
                    );
                  }}
                >
                  {t("download.stop")}
                </Button>
              </div>
            </div>

          </section>

          <section className="work-pane status-pane">
            <div className="pane-heading">
              <span className="pane-step">03</span>
              <div>
                <div className="pane-title">{t("layout.status")}</div>
                <div className="pane-subtitle">{t("layout.statusHint")}</div>
              </div>
            </div>

            <div className="progress-block">
              <div className="progress-heading">
                <strong>{Math.round(progressPercent)}%</strong>
                <span className={`status-badge ${progressFailed ? "is-error" : taskRunning ? "is-live" : ""}`}>
                  {taskRunning
                    ? status?.paused
                      ? t("task.phasePaused")
                      : t("task.phaseRunning")
                    : status?.total
                      ? t("task.phaseDone")
                      : t("layout.ready")}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${progressFailed ? "is-error" : ""}`}
                  style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                />
              </div>
              <div className={`progress-message ${progressFailed ? "is-error" : ""}`}>
                <div>{progressText}</div>
                {status?.total ? (
                  <span>
                    {t("task.phase", {
                      phase: status.running
                        ? status.paused
                          ? t("task.phasePaused")
                          : t("task.phaseRunning")
                        : t("task.phaseDone"),
                      dir: status.outDir || lastOutDir || t("task.folderCreating")
                    })}
                  </span>
                ) : taskRunning ? (
                  <span>{t("task.waitingProgress")}</span>
                ) : null}
              </div>
            </div>

            <div className="metric-grid">
              <div className="metric">
                <span>{t("task.processedShort")}</span>
                <strong>
                  {status?.processed ?? 0}
                  <small> / {status?.total ?? 0}</small>
                </strong>
              </div>
              <div className="metric">
                <span>{t("task.okShort")}</span>
                <strong>{status?.ok ?? 0}</strong>
              </div>
              <div className="metric">
                <span>{t("task.skipShort")}</span>
                <strong>{status?.skip ?? 0}</strong>
              </div>
              <div className="metric is-fail">
                <span>{t("task.failShort")}</span>
                <strong>{status?.fail ?? 0}</strong>
              </div>
            </div>

            {!status?.running && status?.noDataDetails?.length ? (
              <div className="no-data-box">
                <strong>{t("task.noDataTitle")}</strong>
                {status.noDataDetails.slice(0, 3).map((detail) => (
                  <span key={detail.code}>
                    {detail.code}: {formatNoDataReason(t, detail)}
                  </span>
                ))}
                {status.noDataDetails.length > 3 ? (
                  <span>+{status.noDataDetails.length - 3}</span>
                ) : null}
              </div>
            ) : null}

            <div className="status-tools">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={autoOpenFolder}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoOpenFolder(next);
                    void window.asharekit.saveSettings({ autoOpenFolder: next });
                  }}
                />
                <span>{t("task.autoOpen")}</span>
              </label>
              <div className="status-button-grid">
                <Button
                  className="task-list-button"
                  icon={<HistoryOutlined />}
                  onClick={() => setTaskListOpen(true)}
                >
                  {t("task.taskList")}
                </Button>
              </div>
            </div>
          </section>
        </main>

        <footer className="app-footer">
          <div className="footer-path" title={dataDir || defaultDataDir || t("common.notSet")}>
            <FolderOpenOutlined />
            <span className="footer-label">{t("layout.output")}</span>
            <span className="footer-value">
              {dataDir || defaultDataDir || t("common.notSet")}
            </span>
            {lastOutDir ? (
              <button
                type="button"
                className="footer-link"
                onClick={() => void window.asharekit.openFolder(lastOutDir)}
              >
                {t("download.openLastFolder")}
              </button>
            ) : null}
          </div>
          <div className="footer-meta">
            <span>
              {provider === "baostock" ? t("layout.schedule") : t("layout.source")}:
              {" "}
              {provider === "baostock"
                ? t(isMinuteBarType(barType) ? "baostock.schedule.minute" : "baostock.schedule.daily")
                : t("provider.sina")}
            </span>
            <CheckCircleOutlined />
          </div>
        </footer>
      </div>

      {taskListOpen ? (
        <Suspense fallback={null}>
          <TaskManagerModal
            open={taskListOpen}
            onClose={() => setTaskListOpen(false)}
            onTaskStarted={handleTaskStarted}
          />
        </Suspense>
      ) : null}

      {settingsOpen ? (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            dataDir={dataDir}
            defaultDataDir={defaultDataDir}
            dataDirIsDefault={dataDirIsDefault}
            autoOpenFolder={autoOpenFolder}
            locale={locale}
            onLocaleChange={(next) => void setLocale(next)}
            onAutoOpenFolderChange={setAutoOpenFolder}
            onDataDirChange={(dir, isDefault) => {
              setDataDir(dir);
              setDataDirIsDefault(isDefault);
            }}
          />
        </Suspense>
      ) : null}

      {watchlistModalOpen ? (
        <Suspense fallback={null}>
          <WatchlistConfigModal
            open={watchlistModalOpen}
            onClose={() => setWatchlistModalOpen(false)}
            provider={provider}
            groups={watchlistGroups}
            setGroups={setWatchlistGroups}
            activeGroupId={category.startsWith("watchlist:") ? category.slice("watchlist:".length) : watchlistGroups[0]?.id}
            onSwitchGroup={(groupId) => setCategory(`watchlist:${groupId}`)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

export default App;
