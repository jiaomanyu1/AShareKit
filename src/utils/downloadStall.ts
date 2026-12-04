import type { DownloadStatus } from "../types/asharekit";

/** No status file from worker — treat as stuck after this duration. */
export const DOWNLOAD_STALL_NO_STATUS_MS = 3 * 60 * 1000;

/** Task running but no progress fingerprint change — treat as stuck. */
export const DOWNLOAD_STALL_NO_PROGRESS_MS = 15 * 60 * 1000;

export const DOWNLOAD_MAX_AUTO_RETRY = 1;

export type StallKind = "no_status" | "no_progress";

export function downloadProgressFingerprint(status: DownloadStatus): string {
  return [
    status.running,
    status.paused,
    status.processed,
    status.total,
    status.ok,
    status.skip,
    status.fail,
    Number(status.percent).toFixed(2),
    status.message
  ].join("|");
}
