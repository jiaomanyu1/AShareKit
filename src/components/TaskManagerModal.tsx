import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "antd/es/button";
import Input from "antd/es/input";
import Modal from "antd/es/modal";
import message from "antd/es/message";
import DeleteOutlined from "@ant-design/icons/DeleteOutlined";
import EditOutlined from "@ant-design/icons/EditOutlined";
import FolderOpenOutlined from "@ant-design/icons/FolderOpenOutlined";
import HistoryOutlined from "@ant-design/icons/HistoryOutlined";
import PlayCircleOutlined from "@ant-design/icons/PlayCircleOutlined";
import RedoOutlined from "@ant-design/icons/RedoOutlined";
import ReloadOutlined from "@ant-design/icons/ReloadOutlined";
import { useI18n } from "../i18n/I18nProvider";
import type {
  BarType,
  TaskHistoryItem,
  TaskHistoryStatus
} from "../types/asharekit";

type TaskStartedPayload = {
  taskId: string;
  outDir?: string;
  count?: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onTaskStarted: (payload: TaskStartedPayload) => void | Promise<void>;
};

const STATUS_KEYS: Record<TaskHistoryStatus, string> = {
  running: "taskLogs.status.running",
  paused: "taskLogs.status.paused",
  stopped: "taskLogs.status.stopped",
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

function shortTaskId(value: string): string {
  const text = String(value || "").trim();
  return text.length > 10 ? text.slice(0, 10) : text;
}

function formatTaskTime(value: string): string {
  const match = String(value || "").match(/(?:T|\s)(\d{2}:\d{2}:\d{2})/);
  return match?.[1] || "";
}

export default function TaskManagerModal({ open, onClose, onTaskStarted }: Props) {
  const { t } = useI18n();
  const [items, setItems] = useState<TaskHistoryItem[]>([]);
  const [logDir, setLogDir] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [editingTaskId, setEditingTaskId] = useState("");
  const [editingName, setEditingName] = useState("");

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await window.asharekit.listTasks({ limit: 500 });
      if (!result.ok) {
        setError(result.message || t("taskLogs.loadFailed"));
        setItems([]);
        return;
      }
      setItems(result.items ?? []);
      setLogDir(result.logDir || "");
    } catch (err) {
      setError(
        t("taskLogs.loadFailedWithError", {
          error: err instanceof Error ? err.message : String(err)
        })
      );
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    void loadTasks();
  }, [open, loadTasks]);

  useEffect(() => {
    if (!open) {
      setEditingTaskId("");
      setEditingName("");
      setBusyAction("");
    }
  }, [open]);

  const groups = useMemo(() => {
    const byDate = new Map<string, TaskHistoryItem[]>();
    for (const item of items) {
      const date = item.date || t("taskLogs.unknownDate");
      const bucket = byDate.get(date) ?? [];
      bucket.push(item);
      byDate.set(date, bucket);
    }
    return Array.from(byDate.entries()).sort(([left], [right]) => right.localeCompare(left));
  }, [items, t]);

  const totals = useMemo(
    () => ({
      pending: items.filter((item) =>
        ["running", "paused", "stopped", "incomplete"].includes(item.status)
      ).length,
      completed: items.filter((item) => item.completed && item.fail === 0).length,
      withFailures: items.filter((item) => item.fail > 0).length
    }),
    [items]
  );

  const handleOpenLogDir = async () => {
    if (!logDir) return;
    await window.asharekit.openFolder(logDir);
  };

  const handleResume = async (item: TaskHistoryItem) => {
    const actionKey = `${item.taskId}:resume`;
    setBusyAction(actionKey);
    try {
      const result = await window.asharekit.resumeDownload(item.taskId);
      if (!result.ok || !result.taskId) {
        message.error(result.message || t("taskLogs.resumeFailed"));
        return;
      }
      message.success(t("taskLogs.resumeStarted"));
      await onTaskStarted({
        taskId: result.taskId,
        outDir: result.outDir
      });
      onClose();
    } catch (err) {
      message.error(
        t("taskLogs.resumeFailedWithError", {
          error: err instanceof Error ? err.message : String(err)
        })
      );
    } finally {
      setBusyAction("");
    }
  };

  const handleSupplement = async (item: TaskHistoryItem) => {
    const actionKey = `${item.taskId}:supplement`;
    setBusyAction(actionKey);
    try {
      const result = await window.asharekit.retryTaskFromLog({
        taskId: item.taskId,
        taskName: t("taskLogs.supplementName", { name: item.name })
      });
      if (!result.ok || !result.taskId) {
        message.error(result.message || t("taskLogs.retryFailed"));
        return;
      }
      message.success(
        t("taskLogs.retryStarted", {
          count: result.count ?? item.failedCodes.length
        })
      );
      await onTaskStarted({
        taskId: result.taskId,
        outDir: result.outDir,
        count: result.count
      });
      onClose();
    } catch (err) {
      message.error(
        t("taskLogs.retryFailedWithError", {
          error: err instanceof Error ? err.message : String(err)
        })
      );
    } finally {
      setBusyAction("");
    }
  };

  const beginRename = (item: TaskHistoryItem) => {
    setEditingTaskId(item.taskId);
    setEditingName(item.name);
  };

  const cancelRename = () => {
    setEditingTaskId("");
    setEditingName("");
  };

  const saveRename = async (item: TaskHistoryItem) => {
    const name = editingName.trim();
    if (!name) {
      message.warning(t("taskLogs.renameRequired"));
      return;
    }
    const actionKey = `${item.taskId}:rename`;
    setBusyAction(actionKey);
    try {
      const result = await window.asharekit.renameTask({
        taskId: item.taskId,
        name
      });
      if (!result.ok) {
        message.error(result.message || t("taskLogs.renameFailed"));
        return;
      }
      setItems((current) =>
        current.map((task) =>
          task.taskId === item.taskId ? { ...task, name: result.name || name } : task
        )
      );
      message.success(t("taskLogs.renamed"));
      cancelRename();
    } catch (err) {
      message.error(
        t("taskLogs.renameFailedWithError", {
          error: err instanceof Error ? err.message : String(err)
        })
      );
    } finally {
      setBusyAction("");
    }
  };

  const deleteTask = (item: TaskHistoryItem) => {
    Modal.confirm({
      title: t("taskLogs.deleteTitle"),
      content: (
        <div className="task-delete-confirm">
          <strong>{item.name}</strong>
          <span>{t("taskLogs.deleteConfirm")}</span>
        </div>
      ),
      okText: t("taskLogs.delete"),
      cancelText: t("common.cancel"),
      okButtonProps: { danger: true },
      async onOk() {
        const actionKey = `${item.taskId}:delete`;
        setBusyAction(actionKey);
        try {
          const result = await window.asharekit.deleteTask({ taskId: item.taskId });
          if (!result.ok) {
            message.error(result.message || t("taskLogs.deleteFailed"));
            return;
          }
          setItems((current) => current.filter((task) => task.taskId !== item.taskId));
          if (editingTaskId === item.taskId) cancelRename();
          message.success(t("taskLogs.deleted"));
        } catch (err) {
          message.error(
            t("taskLogs.deleteFailedWithError", {
              error: err instanceof Error ? err.message : String(err)
            })
          );
        } finally {
          setBusyAction("");
        }
      }
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={1180}
      className="task-log-modal task-manager-modal"
      maskClosable={!busyAction}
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
              <small>{t("taskLogs.pending")}</small>
              <strong>{totals.pending}</strong>
            </span>
            <span>
              <small>{t("taskLogs.completed")}</small>
              <strong>{totals.completed}</strong>
            </span>
            <span className="is-fail">
              <small>{t("taskLogs.withFailures")}</small>
              <strong>{totals.withFailures}</strong>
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
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void loadTasks()}>
              {t("taskLogs.refresh")}
            </Button>
          </div>
        </div>

        <div className="task-log-scroll">
          {loading && items.length === 0 ? (
            <div className="task-log-empty" aria-busy="true">
              <HistoryOutlined />
              <strong>{t("common.loading")}</strong>
            </div>
          ) : error ? (
            <div className="task-log-empty is-error">
              <HistoryOutlined />
              <strong>{t("taskLogs.loadFailed")}</strong>
              <span>{error}</span>
            </div>
          ) : groups.length === 0 ? (
            <div className="task-log-empty">
              <HistoryOutlined />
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
                      const isEditing = editingTaskId === item.taskId;
                      const resumeBusy = busyAction === `${item.taskId}:resume`;
                      const supplementBusy = busyAction === `${item.taskId}:supplement`;
                      const renameBusy = busyAction === `${item.taskId}:rename`;
                      const actionBusy = Boolean(busyAction);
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
                          key={item.taskId}
                        >
                          <div className="task-log-main">
                            <div className="task-log-row-title">
                              <span className={`task-log-status is-${item.status}`}>
                                {t(STATUS_KEYS[item.status])}
                              </span>
                              {isEditing ? (
                                <div className="task-log-title-editor">
                                  <Input
                                    value={editingName}
                                    maxLength={80}
                                    autoFocus
                                    disabled={renameBusy}
                                    onChange={(event) => setEditingName(event.target.value)}
                                    onPressEnter={() => void saveRename(item)}
                                  />
                                  <Button
                                    type="primary"
                                    size="small"
                                    loading={renameBusy}
                                    onClick={() => void saveRename(item)}
                                  >
                                    {t("common.save")}
                                  </Button>
                                  <Button
                                    size="small"
                                    disabled={renameBusy}
                                    onClick={cancelRename}
                                  >
                                    {t("common.cancel")}
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <strong title={item.name}>{item.name}</strong>
                                  <span className="task-log-id">
                                    #{shortTaskId(item.taskId)}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="task-log-meta">
                              <span>{item.dateRange || item.date}</span>
                              <span>{providerLabel}</span>
                              <span>{barTypeLabel}</span>
                              <span>
                                {formatTaskTime(item.startedAt) || item.startedAt}
                              </span>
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
                            {item.canResume ? (
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlayCircleOutlined />}
                                loading={resumeBusy}
                                disabled={actionBusy}
                                onClick={() => void handleResume(item)}
                              >
                                {t("taskLogs.continue")}
                              </Button>
                            ) : null}
                            {item.canRetry ? (
                              <Button
                                type={item.canResume ? "default" : "primary"}
                                size="small"
                                icon={<RedoOutlined />}
                                loading={supplementBusy}
                                disabled={actionBusy}
                                onClick={() => void handleSupplement(item)}
                              >
                                {t("taskLogs.supplement")}
                              </Button>
                            ) : null}
                            <Button
                              size="small"
                              icon={<EditOutlined />}
                              disabled={actionBusy || isEditing}
                              onClick={() => beginRename(item)}
                            >
                              {t("taskLogs.rename")}
                            </Button>
                            <Button
                              danger
                              size="small"
                              icon={<DeleteOutlined />}
                              disabled={actionBusy || item.running}
                              onClick={() => deleteTask(item)}
                            >
                              {t("taskLogs.delete")}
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
