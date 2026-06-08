import { Alert } from "antd";
import { useI18n } from "../i18n/I18nProvider";
import { BAOSTOCK_SCHEDULE_EN, BAOSTOCK_SCHEDULE_ZH } from "../i18n/schedules";

export default function BaostockScheduleAlert() {
  const { locale, t } = useI18n();
  const lines = locale === "en-US" ? BAOSTOCK_SCHEDULE_EN : BAOSTOCK_SCHEDULE_ZH;

  return (
    <Alert
      type="info"
      showIcon
      className="!py-2 !px-3"
      message={<span className="text-xs font-medium">{t("baostock.scheduleTitle")}</span>}
      description={
        <ul className="mb-0 list-disc pl-4 text-xs leading-5">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      }
    />
  );
}
