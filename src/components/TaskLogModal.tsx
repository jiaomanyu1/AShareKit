import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "antd/es/button";
import Modal from "antd/es/modal";
import message from "antd/es/message";
import FileTextOutlined from "@ant-design/icons/FileTextOutlined";
import FolderOpenOutlined from "@ant-design/icons/FolderOpenOutlined";
import RedoOutlined from "@ant-design/icons/RedoOutlined";
import ReloadOutlined from "@ant-design/icons/ReloadOutlined";
import { useI18n } from "../i18n/I18nProvider";
import type { BarType, TaskLogStatus, TaskLogSummary } from "../types/asharekit";

type RetryStartedPayload = {
  taskId: string;
  outDir?: string;
  count: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onRetryStarted: (payload: RetryStartedPayload) => void | Promise<void>;
};

const STATUS_KEYS: Record<TaskLogStatus, string> = {
  success: "taskLogs.status.success",
  partial: "taskLogs.status.partial",
  failed: "taskLogs.status.failed",
  incomplete: "taskLogs.status.incomplete"
};

const BAR_TYPE_KEYS: Record<BarType, string> = {
  daily: "barType.daily",
  "5m": "barType.m5",
  "15m": "barType.m15",
  "30m": "barType.m30",
  "60m": "barType.m60"
};

function formatLogTime(value: string): string {
  const text = String(value || "");
  const match = text.match(/\b(\d{2}:\d{2}:\d{2})\b/);
  return match?.[1] || text;
}

function shortTaskId(value: string): string {
  const text = String(value || "").trim();
  return text.length > 10 ? text.slice(0, 10) : text;
}

export default function TaskLogModal({ open, onClose, onRetryStarted }: Props) {
  const { t } = useI18n();
  const [items, setItems] = useState<TaskLogSummary[]>([]);
  const [logDir, setLogDir] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryingLog, setRetryingLog] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await window.asharekit.listTaskLogs({ limit: 300 });
      if (!result.ok) {
        setError(result.message || t("taskLogs.loadFailed"));
        setItems([]);
        return;
      }
      setItems(result.items ?? []);
      setLogDir(result.logDir || "");
    } catch (err) {
      setError(t("taskLogs.loadFailedWithError", {
        error: err instanceof Error ? err.message : String(err)
      }));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    void loadLogs();
  }, [open, loadLogs]);

  const groups = useMemo(() => {
    const byDate = new Map<string, TaskLogSummary[]>();
    for (const item of items) {
      const date = item.date || t("taskLogs.unknownDate");
      const bucket = byDate.get(date) ?? [];
      bucket.push(item);
      byDate.set(date, bucket);
    }
    return Array.from(byDate.entries()).sort(([left], [right]) => right.localeCompare(left));
  }, [items, t]);

  const totals = useMemo(
    () =>
      items.reduce(
        (sum, item) => ({
          ok: sum.ok + Number(item.ok || 0),
          skip: sum.skip + Number(item.skip || 0),
          fail: sum.fail + Number(item.fail || 0)
        }),
        { ok: 0, skip: 0, fail: 0 }
      ),
    [items]
  );

  const handleOpenLogDir = async () => {
    if (!logDir) return;
    await window.asharekit.openFolder(logDir);
  };

  const handleRetry = async (item: TaskLogSummary) => {
    setRetryingLog(item.fileName);
    try {
      const result = await window.asharekit.retryTaskFromLog({ logFile: item.fileName });
      if (!result.ok || !result.taskId) {
        message.error(result.message || t("taskLogs.retryFailed"));
        return;
      }
      message.success(
        t("taskLogs.retryStarted", {
          count: result.count ?? item.failedCodes.length
        })
      );
      await onRetryStarted({
        taskId: result.taskId,
        outDir: result.outDir,
        count: result.count ?? item.failedCodes.length
      });
      onClose();
    } catch (err) {
      message.error(
        t("taskLogs.retryFailedWithError", {
          error: err instanceof Error ? err.message : String(err)
        })
      );
    } finally {
      setRetryingLog("");
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={1120}
      className="task-log-modal"
      maskClosable={!retryingLog}
      title={
        <div className="task-log-modal-title">
          <span>{t("taskLogs.title")}</span>
          <small>{t("taskLogs.subtitle")}</small>
        </div>
      }
    >
      <div className="task-log-dialog">
        <div className="task-log-summary-bar">
          <div className="task-log-summary-metrics">
            <span>
              <small>{t("taskLogs.tasks")}</small>
              <strong>{items.length}</strong>
            </span>
            <span>
              <small>{t("taskLogs.success")}</small>
              <strong>{totals.ok}</strong>
            </span>
            <span>
              <small>{t("taskLogs.skipped")}</small>
              <strong>{totals.skip}</strong>
            </span>
            <span className="is-fail">
              <small>{t("taskLogs.failed")}</small>
              <strong>{totals.fail}</strong>
            </span>
          </div>
          <div className="task-log-summary-actions">
            <Button
              icon={<FolderOpenOutlined />}
              disabled={!logDir}
              onClick={() => void handleOpenLogDir()}
            >
              {t("taskLogs.openFolder")}
            </Button>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void loadLogs()}>
              {t("taskLogs.refresh")}
            </Button>
          </div>
        </div>

        <div className="task-log-scroll">
          {loading && items.length === 0 ? (
            <div className="task-log-empty" aria-busy="true">
              <FileTextOutlined />
              <strong>{t("common.loading")}</strong>
            </div>
          ) : error ? (
            <div className="task-log-empty is-error">
              <FileTextOutlined />
              <strong>{t("taskLogs.loadFailed")}</strong>
              <span>{error}</span>
            </div>
          ) : groups.length === 0 ? (
            <div className="task-log-empty">
              <FileTextOutlined />
              <strong>{t("taskLogs.empty")}</strong>
              <span>{t("taskLogs.emptyHint")}</span>
            </div>
          ) : (
            groups.map(([date, dateItems]) => {
              const dateFail = dateItems.reduce((sum, item) => sum + item.fail, 0);
              return (
                <section className="task-log-date-group" key={date}>
                  <header className="task-log-date-heading">
                    <strong>{date}</strong>
                    <span>
                      {t("taskLogs.dateSummary", {
                        count: dateItems.length,
                        fail: dateFail
                      })}
                    </span>
                  </header>
                  <div className="task-log-list">
                    {dateItems.map((item) => {
                      const isRetrying = retryingLog === item.fileName;
                      const providerLabel =
                        item.provider === "baostock"
                          ? "BaoStock"
                          : item.provider === "sina"
                            ? "Sina Finance"
                            : item.provider;
                      const barTypeLabel = BAR_TYPE_KEYS[item.barType]
                        ? t(BAR_TYPE_KEYS[item.barType])
                        : item.barType;
                      return (
                        <article
                          className={`task-log-row is-${item.status}`}
                          key={item.fileName}
                        >
                          <div className="task-log-main">
                            <div className="task-log-row-title">
                              <span className={`task-log-status is-${item.status}`}>
                                {t(STATUS_KEYS[item.status])}
                              </span>
                              <strong title={item.scope}>{item.scope}</strong>
                              <span className="task-log-id">
                                #{shortTaskId(item.taskId)}
                              </span>
                            </div>
                            <div className="task-log-meta">
                              <span>{item.dateRange || item.date}</span>
                              <span>{providerLabel}</span>
                              <span>{barTypeLabel}</span>
                              <span>{formatLogTime(item.startedAt)}</span>
                            </div>
                          </div>

                          <div className="task-log-counts">
                            <span>
                              <small>{t("taskLogs.ok")}</small>
                              <strong>{item.ok}</strong>
                            </span>
                            <span>
                              <small>{t("taskLogs.skip")}</small>
                              <strong>{item.skip}</strong>
                            </span>
                            <span className={item.fail > 0 ? "is-fail" : ""}>
                              <small>{t("taskLogs.fail")}</small>
                              <strong>{item.fail}</strong>
                            </span>
                            <span>
                              <small>{t("taskLogs.total")}</small>
                              <strong>{item.total}</strong>
                            </span>
                          </div>

                          <div className="task-log-actions">
                            <Button
                              type={item.retryable ? "primary" : "default"}
                              size="small"
                              icon={<RedoOutlined />}
                              loading={isRetrying}
                              disabled={!item.retryable || Boolean(retryingLog)}
                              onClick={() => void handleRetry(item)}
                            >
                              {t("taskLogs.retry")}
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
