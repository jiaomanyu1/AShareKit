import Button from "antd/es/button";
import DatePicker from "antd/es/date-picker";
import dayjs, { type Dayjs } from "dayjs";
import { useMemo } from "react";
import type { BarType } from "../types/asharekit";
import { useI18n } from "../i18n/I18nProvider";
import ChoiceButtons from "./ChoiceButtons";
import {
  getPreviousTradingDay,
  resolveQuickPickEndDate
} from "../utils/baostockSchedule";

const DATE_FORMAT = "YYYY-MM-DD";
const ALL_HISTORY_START = "1990-01-01";

type DateMode = "single" | "range";

type Props = {
  mode: DateMode;
  onModeChange: (mode: DateMode) => void;
  singleDate: string;
  onSingleDateChange: (value: string) => void;
  rangeStart: string;
  rangeEnd: string;
  onRangeStartChange: (value: string) => void;
  onRangeEndChange: (value: string) => void;
  barType: BarType;
  adjustQuickPickForTodayAvailability: boolean;
  now: Dayjs;
};

type DateInputProps = {
  value: string;
  placeholder: string;
  onCommit: (value: string) => void;
};

function DateTextInput({ value, placeholder, onCommit }: DateInputProps) {
  return (
    <DatePicker
      size="large"
      className="date-text-input"
      value={dayjs(value, DATE_FORMAT)}
      format={DATE_FORMAT}
      placeholder={placeholder}
      allowClear={false}
      inputReadOnly={false}
      onChange={(date) => {
        if (date) onCommit(date.format(DATE_FORMAT));
      }}
    />
  );
}

export default function DateDownloadSection({
  mode,
  onModeChange,
  singleDate,
  onSingleDateChange,
  rangeStart,
  rangeEnd,
  onRangeStartChange,
  onRangeEndChange,
  barType,
  adjustQuickPickForTodayAvailability,
  now
}: Props) {
  const { t } = useI18n();

  const quickEnd = (): Dayjs => {
    if (!adjustQuickPickForTodayAvailability) return now.startOf("day");
    return resolveQuickPickEndDate(barType, now);
  };

  const quickPicks = useMemo(() => {
    const end = quickEnd();
    const previous =
      adjustQuickPickForTodayAvailability
        ? getPreviousTradingDay(end)
        : now.subtract(1, "day");
    return [
      {
        key: "today",
        label: t("date.today"),
        start: end,
        end,
        singleDate: end,
        rangePreset: false
      },
      {
        key: "yesterday",
        label: t("date.yesterday"),
        start: previous,
        end: previous,
        singleDate: previous,
        rangePreset: false
      },
      {
        key: "last7",
        label: t("date.last7"),
        start: end.subtract(7, "day"),
        end,
        singleDate: end,
        rangePreset: true
      },
      {
        key: "last1m",
        label: t("date.last1m"),
        start: end.subtract(1, "month"),
        end,
        singleDate: end,
        rangePreset: true
      },
      {
        key: "allHistory",
        label: t("date.allHistory"),
        start: dayjs(ALL_HISTORY_START, DATE_FORMAT),
        end,
        singleDate: end,
        rangePreset: true
      }
    ];
  }, [adjustQuickPickForTodayAvailability, barType, now, t]);

  const applyQuick = (pick: (typeof quickPicks)[number]) => {
    if (mode === "single" && !pick.rangePreset) {
      onSingleDateChange(pick.singleDate.format(DATE_FORMAT));
      return;
    }
    if (mode === "single") onModeChange("range");
    onRangeStartChange(pick.start.format(DATE_FORMAT));
    onRangeEndChange(pick.end.format(DATE_FORMAT));
  };

  const isQuickActive = (pick: (typeof quickPicks)[number]) => {
    if (mode === "single") {
      return !pick.rangePreset && singleDate === pick.singleDate.format(DATE_FORMAT);
    }
    return (
      rangeStart === pick.start.format(DATE_FORMAT) &&
      rangeEnd === pick.end.format(DATE_FORMAT)
    );
  };

  return (
    <div className="form-block">
      <div className="field-title-row">
        <span className="field-label">{t("date.section")}</span>
        <ChoiceButtons<DateMode>
          className="choice-buttons--compact"
          value={mode}
          onChange={onModeChange}
          ariaLabel={t("date.section")}
          options={[
            { label: t("date.single"), value: "single" },
            { label: t("date.range"), value: "range" }
          ]}
        />
      </div>
      {mode === "single" ? (
        <DateTextInput
          value={singleDate}
          placeholder={t("date.startPlaceholder")}
          onCommit={onSingleDateChange}
        />
      ) : (
        <div className="date-range-row">
          <DateTextInput
            value={rangeStart}
            placeholder={t("date.startPlaceholder")}
            onCommit={onRangeStartChange}
          />
          <span className="date-range-separator">—</span>
          <DateTextInput
            value={rangeEnd}
            placeholder={t("date.endPlaceholder")}
            onCommit={onRangeEndChange}
          />
        </div>
      )}
      <div className="quick-pick-row">
        {quickPicks.map((pick) => (
          <Button
            key={pick.key}
            type="default"
            className={`quick-pick-button ${isQuickActive(pick) ? "is-active" : ""}`.trim()}
            aria-pressed={isQuickActive(pick)}
            onClick={() => applyQuick(pick)}
          >
            {pick.label}
          </Button>
        ))}
      </div>
      <div className="form-hint">
        {mode === "single"
          ? t("date.currentSingle", { date: singleDate })
          : t("date.currentRange", { start: rangeStart, end: rangeEnd })}
      </div>
    </div>
  );
}
