import { useEffect, useMemo, useState } from "react";
import { AutoComplete, Typography } from "antd";
import type { StockBrief } from "../types/asharekit";
import { normalizeStockCode } from "../utils/stockCode";

const { Text } = Typography;

type Props = {
  provider: string;
  value: string;
  stockName: string;
  onChange: (code: string, name: string) => void;
};

export default function SingleStockPicker({ provider, value, stockName, onChange }: Props) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<StockBrief[]>([]);

  useEffect(() => {
    if (value) {
      setInput(stockName ? `${stockName} (${value})` : value);
    }
  }, [value, stockName]);

  useEffect(() => {
    const query = input.trim();
    if (!query || (value && query === `${stockName} (${value})`)) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await window.asharekit.listStocks({
          provider,
          category: "all",
          query,
          page: 1,
          pageSize: 20
        });
        if (res?.ok) setOptions(res.items || []);
        else setOptions([]);
      } catch {
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [input, provider, value, stockName]);

  const autoOptions = useMemo(
    () =>
      options.map((item) => ({
        value: item.code,
        label: (
          <div className="flex justify-between gap-2">
            <span>{item.name}</span>
            <Text type="secondary" className="text-xs">
              {item.code}
            </Text>
          </div>
        )
      })),
    [options]
  );

  return (
    <div>
      <div className="section-label mb-2">单股下载</div>
      <AutoComplete
        size="large"
        className="w-full"
        value={input}
        options={autoOptions}
        placeholder="输入股票代码或名称，如 600000、贵州茅台"
        notFoundContent={loading ? "搜索中…" : input.trim() ? "无匹配，请检查输入" : "输入关键词搜索"}
        onSearch={(text) => {
          setInput(text);
          if (!text.trim()) onChange("", "");
        }}
        onSelect={(code) => {
          const row = options.find((item) => item.code === code);
          const name = row?.name || code;
          onChange(code, name);
          setInput(`${name} (${code})`);
        }}
        onBlur={() => {
          const code = normalizeStockCode(input);
          if (!code || code.includes(" ")) return;
          const row = options.find((item) => item.code === code);
          if (row) {
            onChange(row.code, row.name);
            setInput(`${row.name} (${row.code})`);
            return;
          }
          if (/^(sh|sz|bj)\.\d{6}$/.test(code)) {
            onChange(code, code);
            setInput(code);
          }
        }}
      />
      {value ? (
        <Text type="secondary" className="mt-2 block text-xs">
          已选：{stockName || value} · {value}
        </Text>
      ) : (
        <Text type="secondary" className="mt-2 block text-xs">
          支持 600000、sh600000、sh.600000 或股票名称搜索
        </Text>
      )}
    </div>
  );
}
