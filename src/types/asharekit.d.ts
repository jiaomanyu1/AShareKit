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
  failReason?: string;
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
      getStatus: (taskId?: string) => Promise<DownloadStatus | null>;
      pauseTask: (taskId?: string) => Promise<{ ok: boolean }>;
      resumeTask: (taskId?: string) => Promise<{ ok: boolean }>;
      stopTask: (taskId?: string) => Promise<{ ok: boolean }>;
      openDataDir: () => Promise<void>;
      openFolder: (folderPath: string) => Promise<{ ok: boolean; message?: string }>;
      exportLog: () => Promise<string>;
      pickDataDir: () => Promise<{ ok: boolean; canceled?: boolean; path?: string }>;
      getSettings: () => Promise<{
        ok: boolean;
        dataDir: string;
        defaultDataDir?: string;
        dataDirIsDefault?: boolean;
        locale?: "zh-CN" | "en-US";
        autoOpenFolder?: boolean;
      }>;
      saveSettings: (payload: {
        locale?: "zh-CN" | "en-US";
        autoOpenFolder?: boolean;
        dataDir?: string;
      }) => Promise<{
        ok: boolean;
        message?: string;
        dataDir: string;
        defaultDataDir?: string;
        dataDirIsDefault?: boolean;
        locale?: "zh-CN" | "en-US";
        autoOpenFolder?: boolean;
      }>;
      testProviderConnection: (payload: { provider?: string }) => Promise<{ ok: boolean; message: string }>;
    };
  }
}

export {};
