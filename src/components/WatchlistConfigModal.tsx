import { useEffect, useMemo, useRef, useState } from "react";
import Button from "antd/es/button";
import Input from "antd/es/input";
import Modal from "antd/es/modal";
import Table from "antd/es/table";
import Typography from "antd/es/typography";
import message from "antd/es/message";
import { useI18n } from "../i18n/I18nProvider";
import ChoiceButtons from "./ChoiceButtons";

const { Text } = Typography;

type StockBrief = {
  code: string;
  name: string;
};

export type WatchlistGroup = {
  id: string;
  name: string;
  codes: string[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  provider: string;
  groups: WatchlistGroup[];
  setGroups: (next: WatchlistGroup[]) => void;
  activeGroupId?: string;
  onSwitchGroup: (groupId: string) => void;
};

export default function WatchlistConfigModal({
  open,
  onClose,
  provider,
  groups,
  setGroups,
  activeGroupId,
  onSwitchGroup
}: Props) {
  const { t } = useI18n();
  const [currentGroupId, setCurrentGroupId] = useState(activeGroupId || groups[0]?.id || "");
  const [newGroupName, setNewGroupName] = useState("");

  const browseCategoryOptions = useMemo(
    () => [
      { value: "all", label: t("category.all") },
      { value: "mainboard", label: t("category.mainboard") },
      { value: "chinext", label: t("category.chinext") },
      { value: "star", label: t("category.star") }
    ],
    [t]
  );

  useEffect(() => {
    if (!open) return;
    if (activeGroupId && groups.some((g) => g.id === activeGroupId)) {
      setCurrentGroupId(activeGroupId);
      return;
    }
    if (!groups.some((g) => g.id === currentGroupId)) {
      setCurrentGroupId(groups[0]?.id || "");
    }
  }, [open, activeGroupId, currentGroupId, groups]);

  const currentGroup = useMemo(
    () => groups.find((group) => group.id === currentGroupId) ?? groups[0],
    [groups, currentGroupId]
  );
  const watchlistSet = useMemo(() => new Set(currentGroup?.codes ?? []), [currentGroup?.codes]);

  const [browseCategory, setBrowseCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<StockBrief[]>([]);
  const [nameByCode, setNameByCode] = useState<Record<string, string>>({});
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    void fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, provider, browseCategory, debouncedQuery, page, pageSize]);

  const fetchList = async (forceRefresh = false) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await window.asharekit.listStocks({
        provider,
        category: browseCategory,
        query: debouncedQuery,
        page,
        pageSize,
        forceRefresh
      });
      if (seq !== requestSeqRef.current) return;
      if (!res?.ok) {
        setItems([]);
        setTotal(0);
        message.error(res?.message || t("watchlist.listQueryFailed"));
        return;
      }
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (Array.isArray(res.items) && res.items.length > 0) {
        setNameByCode((prev) => {
          const next = { ...prev };
          for (const row of res.items) {
            if (row.code) next[row.code] = row.name || row.code;
          }
          return next;
        });
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setItems([]);
      setTotal(0);
      message.error(t("watchlist.listQueryError", { error: String(err) }));
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  };

  const toggleCode = (code: string) => {
    if (!currentGroup) return;
    const next = watchlistSet.has(code)
      ? currentGroup.codes.filter((c) => c !== code)
      : [...currentGroup.codes, code];
    const uniq = Array.from(new Set(next)).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
    setGroups(groups.map((group) => (group.id === currentGroup.id ? { ...group, codes: uniq } : group)));
  };

  const addGroup = () => {
    const name = newGroupName.trim();
    if (!name) {
      message.warning(t("watchlist.groupNameRequired"));
      return;
    }
    if (groups.some((group) => group.name === name)) {
      message.warning(t("watchlist.groupNameExists"));
      return;
    }
    const id = `watchlist-${Date.now()}`;
    const next = [...groups, { id, name, codes: [] }];
    setGroups(next);
    setNewGroupName("");
    setCurrentGroupId(id);
    onSwitchGroup(id);
  };

  const removeCurrentGroup = () => {
    if (!currentGroup) return;
    if (groups.length <= 1) {
      message.warning(t("watchlist.atLeastOneGroup"));
      return;
    }
    const next = groups.filter((group) => group.id !== currentGroup.id);
    setGroups(next);
    const fallbackId = next[0]?.id || "";
    setCurrentGroupId(fallbackId);
    onSwitchGroup(fallbackId);
  };

  const refreshAllStocks = async () => {
    setRefreshLoading(true);
    try {
      const result = await window.asharekit.refreshStocks({ provider });
      if (!result.ok) {
        message.error(result.message || t("watchlist.refreshFailed"));
        return;
      }
      message.success(t("watchlist.refreshDone", { count: result.total ?? 0 }));
      setPage(1);
      await fetchList();
    } catch (err) {
      message.error(t("watchlist.refreshError", { error: String(err) }));
    } finally {
      setRefreshLoading(false);
    }
  };

  const selectedItems = useMemo(
    () =>
      (currentGroup?.codes ?? []).map((code) => ({
        code,
        name: nameByCode[code] || code
      })),
    [currentGroup?.codes, nameByCode]
  );

  const selectedColumns = [
    {
      title: t("watchlist.stockName"),
      dataIndex: "name",
      key: "name"
    },
    {
      title: t("watchlist.code"),
      dataIndex: "code",
      key: "code",
      width: 130
    },
    {
      title: t("watchlist.action"),
      key: "action",
      width: 110,
      render: (_: unknown, record: StockBrief) => (
        <Button danger onClick={() => toggleCode(record.code)}>
          {t("watchlist.remove")}
        </Button>
      )
    }
  ];

  const candidateColumns = [
    {
      title: t("watchlist.stockName"),
      dataIndex: "name",
      key: "name",
      render: (text: string) => <span>{text}</span>
    },
    {
      title: t("watchlist.code"),
      dataIndex: "code",
      key: "code",
      width: 140
    },
    {
      title: t("watchlist.action"),
      key: "action",
      width: 160,
      render: (_: unknown, record: StockBrief) => {
        const inWatch = watchlistSet.has(record.code);
        return (
          <Button type={inWatch ? "default" : "primary"} onClick={() => toggleCode(record.code)}>
            {inWatch ? t("watchlist.inLeft") : t("watchlist.addLeft")}
          </Button>
        );
      }
    }
  ];

  return (
    <Modal
      className="watchlist-config-modal"
      title={t("watchlist.title")}
      open={open}
      onCancel={onClose}
      onOk={onClose}
      width={1220}
      centered
      okText={t("watchlist.done")}
      cancelText={t("watchlist.close")}
      destroyOnClose
    >
      <div className="watchlist-dialog">
        <div className="watchlist-toolbar">
          <div className="watchlist-toolbar-block">
            <span className="watchlist-control-label">{t("watchlist.currentGroup")}</span>
            <ChoiceButtons
              className="choice-buttons--compact"
              value={currentGroup?.id || ""}
              options={groups.map((group) => ({
                value: group.id,
                label: `${group.name} (${group.codes.length})`
              }))}
              ariaLabel={t("watchlist.currentGroup")}
              onChange={(value: string) => {
                setCurrentGroupId(value);
                onSwitchGroup(value);
              }}
            />
          </div>

          <div className="watchlist-toolbar-block">
            <span className="watchlist-control-label">{t("watchlist.newGroup")}</span>
            <div className="watchlist-inline-actions">
              <Input
                size="large"
                value={newGroupName}
                placeholder={t("watchlist.newGroupPlaceholder")}
                onChange={(e) => setNewGroupName(e.target.value)}
                onPressEnter={addGroup}
              />
              <Button size="large" onClick={addGroup}>
                {t("watchlist.addGroup")}
              </Button>
              <Button size="large" danger onClick={removeCurrentGroup}>
                {t("watchlist.removeGroup")}
              </Button>
            </div>
          </div>
        </div>

        <div className="watchlist-filter-bar">
          <div className="watchlist-filter-choice">
            <span className="watchlist-control-label">{t("watchlist.category")}</span>
            <ChoiceButtons
              className="choice-buttons--compact"
              value={browseCategory}
              options={browseCategoryOptions}
              ariaLabel={t("watchlist.category")}
              onChange={(v: string) => {
                setBrowseCategory(v);
                setPage(1);
              }}
            />
          </div>

          <div className="watchlist-filter-search">
            <span className="watchlist-control-label">{t("watchlist.search")}</span>
            <Input
              size="large"
              value={query}
              placeholder={t("watchlist.searchPlaceholder")}
              onChange={(e) => setQuery(e.target.value)}
              allowClear
            />
          </div>

          <Button
            size="large"
            onClick={() => {
              setQuery("");
              setPage(1);
              setItems([]);
              setTotal(0);
            }}
          >
            {t("watchlist.clearSearch")}
          </Button>
          <Button size="large" loading={refreshLoading} onClick={refreshAllStocks}>
            {t("watchlist.refresh")}
          </Button>
        </div>

        <div className="watchlist-columns">
          <section className="watchlist-panel">
            <div className="watchlist-panel-heading">
              <Text strong>{t("watchlist.selectedHeader")}</Text>
              <Text type="secondary">
                {t("watchlist.currentCount", { count: currentGroup?.codes.length ?? 0 })}
              </Text>
            </div>
            <Table<StockBrief>
              rowKey="code"
              columns={selectedColumns}
              dataSource={selectedItems}
              size="small"
              pagination={false}
              locale={{ emptyText: t("watchlist.emptySelected") }}
              scroll={{ y: 360 }}
            />
          </section>

          <section className="watchlist-panel">
            <div className="watchlist-panel-heading">
              <Text strong>{t("watchlist.candidateHeader")}</Text>
            </div>
            <Table<StockBrief>
              rowKey="code"
              loading={loading}
              columns={candidateColumns}
              dataSource={items}
              size="small"
              pagination={{
                current: page,
                pageSize,
                total,
                onChange: (p) => {
                  setPage(p);
                }
              }}
              scroll={{ y: 360 }}
            />
          </section>
        </div>
      </div>
    </Modal>
  );
}

