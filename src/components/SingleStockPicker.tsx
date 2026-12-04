import { useEffect, useMemo, useRef, useState } from "react";
import SearchOutlined from "@ant-design/icons/SearchOutlined";
import Input from "antd/es/input";
import type { StockBrief } from "../types/asharekit";
import { normalizeStockCode } from "../utils/stockCode";
import { useI18n } from "../i18n/I18nProvider";

type Props = {
  provider: string;
  value: string;
  stockName: string;
  onChange: (code: string, name: string) => void;
};

export default function SingleStockPicker({ provider, value, stockName, onChange }: Props) {
  const { t } = useI18n();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<StockBrief[]>([]);
  const requestSeqRef = useRef(0);
  const selectedLabel = value ? (stockName ? `${stockName} (${value})` : value) : "";

  useEffect(() => {
    if (value) {
      setInput(selectedLabel);
    }
  }, [selectedLabel, value]);

  useEffect(() => {
    const query = input.trim();
    if (!query || (value && query === selectedLabel)) {
      setLoading(false);
      setOptions([]);
      return;
    }

    const seq = ++requestSeqRef.current;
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
        if (seq !== requestSeqRef.current) return;
        if (res?.ok) setOptions(res.items || []);
        else setOptions([]);
      } catch {
        if (seq !== requestSeqRef.current) return;
        setOptions([]);
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [input, provider, value, stockName]);

  const autoOptions = useMemo(
    () =>
      options.slice(0, 4).map((item) => ({
        ...item,
        selected: item.code === value
      })),
    [options, value]
  );

  return (
    <div className="form-block">
      <div className="field-label">{t("singleStock.section")}</div>
      <Input
        size="large"
        className="w-full"
        value={input}
        placeholder={t("singleStock.placeholder")}
        prefix={<SearchOutlined />}
        onChange={(event) => {
          const text = event.target.value;
          setInput(text);
          if (value && text !== selectedLabel) onChange("", "");
        }}
        onPressEnter={() => {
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
      {autoOptions.length > 0 && input.trim() !== selectedLabel ? (
        <div className="stock-result-list">
          {autoOptions.map((item) => (
            <button
              key={item.code}
              type="button"
              className={`stock-result ${item.selected ? "is-selected" : ""}`.trim()}
              onClick={() => {
                onChange(item.code, item.name);
                setInput(`${item.name} (${item.code})`);
              }}
            >
              <span className="stock-result-name">{item.name}</span>
              <span className="stock-result-code">{item.code}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="form-hint">
        {value
          ? t("singleStock.selected", { name: stockName || value, code: value })
          : loading
            ? t("singleStock.searching")
            : input.trim()
              ? t("singleStock.noMatch")
              : t("singleStock.hintFormats")}
      </div>
    </div>
  );
}
