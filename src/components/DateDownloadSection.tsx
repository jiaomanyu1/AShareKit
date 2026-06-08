import { Button, DatePicker, Radio, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import type { BarType } from "../types/asharekit";
import { useI18n } from "../i18n/I18nProvider";
import {
  getPreviousTradingDay,
  parseDateInput,
  resolveQuickPickEndDate
} from "../utils/baostockSchedule";

const { Text } = Typography;
const DATE_FORMAT = "YYYY-MM-DD";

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
};

function toDayjs(value: string): Dayjs | null {
  const parsed = parseDateInput(value);
  return parsed ? dayjs(parsed) : null;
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
  adjustQuickPickForTodayAvailability
}: Props) {
  const { t } = useI18n();

  const quickEnd = (): Dayjs => {
    if (!adjustQuickPickForTodayAvailability) return dayjs().startOf("day");
    return resolveQuickPickEndDate(barType);
  };

  const applyQuick = (start: Dayjs, end?: Dayjs) => {
    const s = start.format(DATE_FORMAT);
    const e = (end ?? start).format(DATE_FORMAT);
    if (mode === "single") {
      onSingleDateChange(s);
      return;
    }
    onRangeStartChange(s);
    onRangeEndChange(e);
  };

  return (
    <div>
      <div className="section-label mb-2">{t("date.section")}</div>
      <Radio.Group
        className="mb-3"
        value={mode}
        onChange={(e) => onModeChange(e.target.value as DateMode)}
        optionType="button"
        buttonStyle="solid"
        options={[
          { label: t("date.single"), value: "single" },
          { label: t("date.range"), value: "range" }
        ]}
      />
      {mode === "single" ? (
        <DatePicker
          size="large"
          className="w-full"
          format={DATE_FORMAT}
          inputReadOnly={false}
          allowClear={false}
          value={toDayjs(singleDate)}
          onChange={(d) => {
            if (d) onSingleDateChange(d.format(DATE_FORMAT));
          }}
          onBlur={(e) => {
            const parsed = parseDateInput((e.target as HTMLInputElement).value);
            if (parsed) onSingleDateChange(parsed);
          }}
        />
      ) : (
        <div className="flex w-full gap-2">
          <DatePicker
            size="large"
            className="flex-1"
            format={DATE_FORMAT}
            placeholder={t("date.startPlaceholder")}
            inputReadOnly={false}
            allowClear={false}
            value={toDayjs(rangeStart)}
            onChange={(d) => {
              if (d) onRangeStartChange(d.format(DATE_FORMAT));
            }}
            onBlur={(e) => {
              const parsed = parseDateInput((e.target as HTMLInputElement).value);
              if (parsed) onRangeStartChange(parsed);
            }}
          />
          <DatePicker
            size="large"
            className="flex-1"
            format={DATE_FORMAT}
            placeholder={t("date.endPlaceholder")}
            inputReadOnly={false}
            allowClear={false}
            value={toDayjs(rangeEnd)}
            onChange={(d) => {
              if (d) onRangeEndChange(d.format(DATE_FORMAT));
            }}
            onBlur={(e) => {
              const parsed = parseDateInput((e.target as HTMLInputElement).value);
              if (parsed) onRangeEndChange(parsed);
            }}
          />
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="small" onClick={() => applyQuick(quickEnd())}>
          {t("date.today")}
        </Button>
        <Button
          size="small"
          onClick={() =>
            applyQuick(
              adjustQuickPickForTodayAvailability
                ? getPreviousTradingDay(quickEnd())
                : dayjs().subtract(1, "day")
            )
          }
        >
          {t("date.yesterday")}
        </Button>
        <Button
          size="small"
          onClick={() => {
            const end = quickEnd();
            applyQuick(end.subtract(7, "day"), end);
          }}
        >
          {t("date.last7")}
        </Button>
        <Button
          size="small"
          onClick={() => {
            const end = quickEnd();
            applyQuick(end.subtract(1, "month"), end);
          }}
        >
          {t("date.last1m")}
        </Button>
      </div>
      <Text type="secondary" className="mt-2 block text-xs">
        {t("date.hint")}
        {mode === "single"
          ? ` · ${t("date.currentSingle", { date: singleDate })}`
          : ` · ${t("date.currentRange", { start: rangeStart, end: rangeEnd })}`}
      </Text>
    </div>
  );
}
