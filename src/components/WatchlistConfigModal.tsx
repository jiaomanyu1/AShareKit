import { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, Select, Space, Table, Typography, message } from "antd";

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

const browseCategoryOptions = [
  { value: "all", label: "全部A股" },
  { value: "mainboard", label: "沪深主板" },
  { value: "chinext", label: "创业板" },
  { value: "star", label: "科创板" }
];

export default function WatchlistConfigModal({
  open,
  onClose,
  provider,
  groups,
  setGroups,
  activeGroupId,
  onSwitchGroup
}: Props) {
  const [currentGroupId, setCurrentGroupId] = useState(activeGroupId || groups[0]?.id || "");
  const [newGroupName, setNewGroupName] = useState("");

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
  const [pageSize, setPageSize] = useState(20);

  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<StockBrief[]>([]);
  const [nameByCode, setNameByCode] = useState<Record<string, string>>({});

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
      if (!res?.ok) {
        setItems([]);
        setTotal(0);
        message.error(res?.message || "股票列表查询失败");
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
      setItems([]);
      setTotal(0);
      message.error(`股票列表查询异常: ${String(err)}`);
    } finally {
      setLoading(false);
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
      message.warning("请输入分组名");
      return;
    }
    if (groups.some((group) => group.name === name)) {
      message.warning("分组名已存在");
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
      message.warning("至少保留一个分组");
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
        message.error(result.message || "刷新失败");
        return;
      }
      message.success(`已刷新股票库：${result.total} 只`);
      setPage(1);
      await fetchList();
    } catch (err) {
      message.error(`刷新异常: ${String(err)}`);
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
      title: "股票名称",
      dataIndex: "name",
      key: "name"
    },
    {
      title: "代码",
      dataIndex: "code",
      key: "code",
      width: 130
    },
    {
      title: "操作",
      key: "action",
      width: 110,
      render: (_: unknown, record: StockBrief) => (
        <Button danger onClick={() => toggleCode(record.code)}>
          移除
        </Button>
      )
    }
  ];

  const candidateColumns = [
    {
      title: "股票名称",
      dataIndex: "name",
      key: "name",
      render: (text: string) => <span>{text}</span>
    },
    {
      title: "代码",
      dataIndex: "code",
      key: "code",
      width: 140
    },
    {
      title: "操作",
      key: "action",
      width: 160,
      render: (_: unknown, record: StockBrief) => {
        const inWatch = watchlistSet.has(record.code);
        return (
          <Button type={inWatch ? "default" : "primary"} onClick={() => toggleCode(record.code)}>
            {inWatch ? "已在左侧" : "加入左侧"}
          </Button>
        );
      }
    }
  ];

  return (
    <Modal
      title="自选股分组配置"
      open={open}
      onCancel={onClose}
      onOk={onClose}
      width={900}
      okText="完成"
      cancelText="关闭"
      destroyOnClose
    >
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <div className="flex items-center justify-between gap-4">
          <Text type="secondary">当前分组股票数：{currentGroup?.codes.length ?? 0}</Text>
          <Button
            onClick={() => {
              setQuery("");
              setPage(1);
              setItems([]);
              setTotal(0);
            }}
          >
            清空搜索
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_auto_auto]">
          <div>
            <Text>当前分组</Text>
            <Select
              className="mt-1 w-full"
              size="large"
              value={currentGroup?.id}
              options={groups.map((group) => ({ value: group.id, label: `${group.name}（${group.codes.length}）` }))}
              onChange={(value) => {
                setCurrentGroupId(value);
                onSwitchGroup(value);
              }}
            />
          </div>
          <div>
            <Text>新增分组</Text>
            <Input
              className="mt-1"
              size="large"
              value={newGroupName}
              placeholder="例：自选股23"
              onChange={(e) => setNewGroupName(e.target.value)}
              onPressEnter={addGroup}
            />
          </div>
          <Button className="self-end" onClick={addGroup}>
            新增分组
          </Button>
          <Button danger className="self-end" onClick={removeCurrentGroup}>
            删除当前组
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Text>股票分类</Text>
            <Select
              className="mt-1 w-full"
              size="large"
              value={browseCategory}
              onChange={(v) => {
                setBrowseCategory(v);
                setPage(1);
              }}
              options={browseCategoryOptions}
            />
          </div>

          <div>
            <Text>查询名称/代码</Text>
            <Input
              className="mt-1"
              size="large"
              value={query}
              placeholder="输入1个字即可实时联想，如：茅 / 贵 / 600"
              onChange={(e) => setQuery(e.target.value)}
              allowClear
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button loading={refreshLoading} onClick={refreshAllStocks}>
            刷新全部股票名称+ID
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Text strong>左侧 · 当前分组自选股</Text>
            <Table<StockBrief>
              className="mt-2"
              rowKey="code"
              columns={selectedColumns}
              dataSource={selectedItems}
              size="small"
              pagination={false}
              locale={{ emptyText: "当前分组还没有添加股票" }}
              scroll={{ y: 340 }}
            />
          </div>
          <div>
            <Text strong>右侧 · 可添加股票列表</Text>
            <Table<StockBrief>
              className="mt-2"
              rowKey="code"
              loading={loading}
              columns={candidateColumns}
              dataSource={items}
              size="small"
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                pageSizeOptions: ["10", "20", "50"],
                onChange: (p, ps) => {
                  setPage(p);
                  setPageSize(ps || 20);
                }
              }}
              scroll={{ y: 340 }}
            />
          </div>
        </div>
      </Space>
    </Modal>
  );
}

