import type { AppLocale } from "../i18n/types";

export interface NoDataDetail {
  code: string;
  reason: string;
}

export interface DownloadStatus {
  running: boolean;
  paused?: boolean;
  percent: number;
  message: string;
  processed: number;
  total: number;
  ok: number;
  skip: number;
  fail: number;
  outDir: string;
  noDataDetails?: NoDataDetail[];
  noDataCount?: number;
  failReason?: string;
  finished?: boolean;
  failed?: boolean;
  resumeAvailable?: boolean;
}

export interface ResumableTask {
  taskId: string;
  processed: number;
  total: number;
  outDir: string;
  message?: string;
  updatedAt?: string;
}

export type TaskLogStatus = "success" | "partial" | "failed" | "incomplete";

export interface TaskLogSummary {
  id: string;
  fileName: string;
  logPath: string;
  taskId: string;
  startedAt: string;
  endedAt: string;
  modifiedAt: string;
  date: string;
  status: TaskLogStatus;
  completed: boolean;
  scope: string;
  dateRange: string;
  startDate: string;
  endDate: string;
  latestOnly: boolean;
  provider: string;
  barType: BarType;
  outDir: string;
  total: number;
  ok: number;
  skip: number;
  fail: number;
  failedCodes: string[];
  retryable: boolean;
  sizeBytes: number;
}

export interface TaskLogsResult {
  ok: boolean;
  items: TaskLogSummary[];
  total: number;
  logDir: string;
  message?: string;
}

export type TaskHistoryStatus =
  | "running"
  | "paused"
  | "stopped"
  | "success"
  | "partial"
  | "failed"
  | "incomplete";

export interface TaskHistoryItem {
  taskId: string;
  name: string;
  status: TaskHistoryStatus;
  completed: boolean;
  running: boolean;
  paused: boolean;
  canResume: boolean;
  canRetry: boolean;
  processed: number;
  total: number;
  ok: number;
  skip: number;
  fail: number;
  failedCodes: string[];
  startedAt: string;
  updatedAt: string;
  date: string;
  dateRange: string;
  startDate: string;
  endDate: string;
  provider: string;
  barType: BarType;
  outDir: string;
  fileName: string;
  logFiles: string[];
}

export interface TaskHistoryResult {
  ok: boolean;
  items: TaskHistoryItem[];
  total: number;
  logDir: string;
  message?: string;
}

export type BarType = "daily" | "5m" | "15m" | "30m" | "60m";

export interface TaskLogContext {
  downloadScope: "group" | "single";
  dateMode: "single" | "range";
  categoryLabel: string;
  categoryValue: string;
  providerLabel: string;
  barTypeLabel: string;
  singleStock?: { code: string; name: string };
  watchlistGroup?: { id: string; name: string; codes: string[] };
  autoOpenFolder: boolean;
  dataDir: string;
}

export interface DownloadPayload {
  provider: string;
  taskName?: string;
  category?: string;
  customCodes?: string[];
  groupName?: string;
  stockCount?: number;
  barType?: BarType;
  startDate?: string;
  endDate?: string;
  latestOnly?: boolean;
  retry?: number;
  delay?: number;
  limit?: number;
  codeNameMap?: Record<string, string>;
  logContext?: TaskLogContext;
}

export interface StockBrief {
  code: string;
  name: string;
}

export interface StocksListResult {
  ok: boolean;
  total: number;
  items: StockBrief[];
  message?: string;
}

declare global {
  interface Window {
    asharekit: {
      runDownload: (payload: DownloadPayload) => Promise<{ ok: boolean; message: string; taskId?: string; outDir?: string }>;
      listStocks: (payload: {
        provider?: string;
        category: string;
        query?: string;
        page?: number;
        pageSize?: number;
        forceRefresh?: boolean;
      }) => Promise<StocksListResult>;
      refreshStocks: (payload: { provider?: string }) => Promise<{ ok: boolean; total: number; message?: string }>;
      listCategoryCounts: (payload: { provider?: string }) => Promise<{
        ok: boolean;
        counts: Record<string, number>;
        total: number;
        message?: string;
      }>;
      getStatus: (taskId?: string) => Promise<DownloadStatus | null>;
      pauseTask: (taskId?: string) => Promise<{ ok: boolean }>;
      resumeTask: (taskId?: string) => Promise<{ ok: boolean }>;
      stopTask: (taskId?: string) => Promise<{ ok: boolean; resumable?: boolean }>;
      getResumableTask: () => Promise<{ ok: boolean; taskId?: string } & Partial<ResumableTask>>;
      resumeDownload: (taskId: string) => Promise<{
        ok: boolean;
        message: string;
        taskId?: string;
        outDir?: string;
      }>;
      openDataDir: () => Promise<void>;
      openFolder: (folderPath: string) => Promise<{ ok: boolean; message?: string }>;
      openGamePage: () => Promise<{ ok: boolean; message?: string }>;
      exportLog: () => Promise<string>;
      listTasks: (payload?: { limit?: number }) => Promise<TaskHistoryResult>;
      renameTask: (payload: { taskId: string; name: string }) => Promise<{
        ok: boolean;
        taskId?: string;
        name?: string;
        message?: string;
      }>;
      deleteTask: (payload: { taskId: string }) => Promise<{
        ok: boolean;
        taskId?: string;
        deletedFiles?: number;
        message?: string;
      }>;
      listTaskLogs: (payload?: { limit?: number }) => Promise<TaskLogsResult>;
      retryTaskFromLog: (payload: { logFile?: string; taskId?: string; taskName?: string }) => Promise<{
        ok: boolean;
        message: string;
        taskId?: string;
        outDir?: string;
        count?: number;
        sourceLog?: string;
      }>;
      parseFailedCodes: (payload: { logText: string }) => Promise<{
        ok: boolean;
        codes?: string[];
        count?: number;
        message?: string;
      }>;
      pickDataDir: () => Promise<{ ok: boolean; canceled?: boolean; path?: string }>;
      getSettings: () => Promise<{
        ok: boolean;
        dataDir: string;
        defaultDataDir?: string;
        dataDirIsDefault?: boolean;
        locale?: AppLocale;
        autoOpenFolder?: boolean;
      }>;
      saveSettings: (payload: {
        locale?: AppLocale;
        autoOpenFolder?: boolean;
        dataDir?: string;
      }) => Promise<{
        ok: boolean;
        message?: string;
        dataDir: string;
        defaultDataDir?: string;
        dataDirIsDefault?: boolean;
        locale?: AppLocale;
        autoOpenFolder?: boolean;
      }>;
      testProviderConnection: (payload: { provider?: string }) => Promise<{ ok: boolean; message: string }>;
    };
  }
}

export {};
