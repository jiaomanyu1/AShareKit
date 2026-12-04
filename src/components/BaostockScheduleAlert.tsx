import Alert from "antd/es/alert";
import { useI18n } from "../i18n/I18nProvider";

const SCHEDULE_KEYS = [
  "baostock.schedule.daily",
  "baostock.schedule.adjust",
  "baostock.schedule.minute",
  "baostock.schedule.finance",
  "baostock.schedule.weekly",
  "baostock.schedule.monthly"
] as const;

export default function BaostockScheduleAlert() {
  const { t } = useI18n();

  return (
    <Alert
      type="info"
      showIcon
      className="!py-2 !px-3"
      message={<span className="text-xs font-medium">{t("baostock.scheduleTitle")}</span>}
      description={
        <ul className="mb-0 list-disc pl-4 text-xs leading-5">
          {SCHEDULE_KEYS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      }
    />
  );
}
