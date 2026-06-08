import type { MessageTree } from "../types";

const enUS: MessageTree = {
  app: {
    brand: "AShareKit",
    title: "A-Share Historical Data Downloader",
    subtitle:
      "One-click downloads for non-technical users. Multiple data sources with standardized CSV export for game import."
  },
  settings: {
    title: "Settings",
    language: "Language",
    languageZh: "简体中文",
    languageEn: "English",
    dataDir: "Download folder (absolute path)",
    dataDirHint:
      "Root folder for CSV exports. Each run creates dated subfolders underneath. Use Reset to restore the built-in default under the app directory.",
    dataDirBrowse: "Choose folder",
    dataDirReset: "Reset to default",
    dataDirDefaultLabel: "Default path",
    dataDirPickCanceled: "Selection canceled",
    dataDirSaveFailed: "Could not save folder",
    autoOpenFolder: "Open folder when download completes",
    saved: "Settings saved"
  },
  common: {
    settings: "Settings",
    notSet: "Not set",
    calculating: "Calculating…",
    available: "Available",
    free: "Free"
  },
  provider: {
    section: "Data source",
    baostock: "BaoStock",
    test: "Test Connection"
  },
  date: {
    section: "Download dates",
    single: "Single day",
    range: "Date range",
    startPlaceholder: "Start date",
    endPlaceholder: "End date",
    today: "Today",
    yesterday: "Yesterday",
    last7: "Last 7 days",
    last1m: "Last month",
    hint: "Type a date as YYYY-MM-DD (e.g. 2025-06-04)",
    currentSingle: "Current: {date}",
    currentRange: "Current: {start} to {end}"
  },
  barType: {
    section: "Bar type",
    daily: "Daily",
    m5: "5 min",
    m15: "15 min",
    m30: "30 min",
    m60: "60 min"
  },
  scope: {
    section: "Download scope",
    group: "By category / watchlist",
    single: "Single stock",
    categorySection: "Stock category"
  },
  category: {
    all: "All A-shares",
    mainboard: "Main board",
    chinext: "ChiNext",
    star: "STAR Market"
  },
  download: {
    countSection: "Download size",
    stockCount: "Stocks this run: {count}",
    dataRoot: "Data folder: {path} (relative; a new subfolder is created each run)",
    lastOutput: "Latest output: {path}",
    watchlistConfig: "Watchlist",
    groupStockCount: "Stocks in group: {count}",
    singleMode: "Single: {name}",
    start: "Download",
    openLastFolder: "Open output folder",
    openDataRoot: "Open data folder",
    pause: "Pause",
    resume: "Resume",
    stop: "Stop",
    todayAvailable: "✓ Range includes today — {reason}",
    includesTodayWait: "Range includes today; today's data is not available yet"
  },
  task: {
    section: "Task status",
    exportLog: "Export log",
    currentProvider: "Data source: {name}",
    processed: "Processed: {done} / {total}",
    result: "OK: {ok} | Skipped: {skip} | Failed: {fail}",
    phase: "Phase: {phase} · Output: {dir}",
    phaseRunning: "Downloading",
    phasePaused: "Paused",
    phaseDone: "Finished",
    folderCreating: "Creating…",
    waitingProgress: "Waiting for first progress update…",
    noDataTitle: "No CSV for these symbols (no data):",
    autoOpen: "Open folder when download completes"
  },
  progress: {
    ready: "Ready. Configure options and start a download.",
    submitting: "Submitting download task…",
    taskCreated: "Task created, connecting to worker… ({n})",
    taskStuck:
      "Task created but no progress for a long time. It will be stopped and retried once; if it still fails, check your network or switch data source.",
    stallNoStatus: "No response from the worker for a long time. Stopping and retrying…",
    stallNoProgress: "No progress update for a long time. Stopping and retrying…",
    total: "Progress {done}/{total} ({pct}%)",
    paused: "Paused",
    summary: "Result: OK {ok} · Skipped {skip} · Failed {fail}",
    noDataBrief: "No data: {brief}{more}",
    noDataMore: " (+{count} more)"
  },
  message: {
    pickStock: "Select or enter a stock to download",
    watchlistEmpty: "Add at least one symbol to the watchlist",
    minuteOnlyBaostock: "Intraday bars are only supported via BaoStock",
    taskRunning: "A task is already running. Wait or stop it first.",
    taskStarted: "Task started",
    taskStartedOut: "Task started. Output: {path}",
    taskFailed: "Task failed: {error}",
    paused: "Pause requested",
    resumed: "Task resumed",
    stopped: "Stop requested",
    logExported: "Log saved to: {path}",
    downloadDoneOpen: "Download complete — folder opened",
    noDataCsv: "{count} symbols had no data (no CSV): {lines}",
    taskFailedTitle: "Download task failed",
    downloadFailedTitle: "Some or all downloads failed",
    downloadStallRetryStarted: "Download restarted automatically",
    downloadStallFailedTitle: "Download timed out",
    downloadStallFailedBody:
      "Still no progress after automatic retries. Your network may be unstable or the current data source may be unavailable. Try again later or switch to “{alt}” (current: {provider}).",
    downloadStallGiveUp: "Download timed out and was stopped. Check your network or try another data source."
  },
  baostock: {
    scheduleTitle: "BaoStock daily data update times"
  },
  logContext: {
    singleStock: "Single stock",
    singlePrefix: "Single"
  },
  watchlist: {
    defaultName: "Watchlist 1"
  }
};

export default enUS;
