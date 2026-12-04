import Button from "antd/es/button";
import Checkbox from "antd/es/checkbox";
import Input from "antd/es/input";
import Modal from "antd/es/modal";
import Space from "antd/es/space";
import Typography from "antd/es/typography";
import message from "antd/es/message";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { LOCALE_META } from "../i18n/localeMeta";
import { APP_LOCALES, type AppLocale } from "../i18n/types";
import ChoiceButtons from "./ChoiceButtons";

const { Text } = Typography;

type Props = {
  open: boolean;
  onClose: () => void;
  dataDir: string;
  defaultDataDir: string;
  dataDirIsDefault: boolean;
  autoOpenFolder: boolean;
  locale: AppLocale;
  onLocaleChange: (value: AppLocale) => void;
  onAutoOpenFolderChange: (value: boolean) => void;
  onDataDirChange: (value: string, isDefault: boolean) => void;
};

export default function SettingsModal({
  open,
  onClose,
  dataDir,
  defaultDataDir,
  dataDirIsDefault,
  autoOpenFolder,
  locale,
  onLocaleChange,
  onAutoOpenFolderChange,
  onDataDirChange
}: Props) {
  const { t } = useI18n();
  const [draftAutoOpen, setDraftAutoOpen] = useState(autoOpenFolder);
  const [draftDataDir, setDraftDataDir] = useState(dataDir);
  const [draftIsDefault, setDraftIsDefault] = useState(dataDirIsDefault);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftAutoOpen(autoOpenFolder);
    setDraftDataDir(dataDir);
    setDraftIsDefault(dataDirIsDefault);
  }, [open, autoOpenFolder, dataDir, dataDirIsDefault]);

  const handleBrowse = async () => {
    setPicking(true);
    try {
      const res = await window.asharekit.pickDataDir();
      if (res?.canceled) {
        message.info(t("settings.dataDirPickCanceled"));
        return;
      }
      if (res?.ok && res.path) {
        setDraftDataDir(res.path);
        setDraftIsDefault(false);
      }
    } finally {
      setPicking(false);
    }
  };

  const handleResetDataDir = () => {
    setDraftDataDir(defaultDataDir);
    setDraftIsDefault(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const dataDirChanged = draftDataDir !== dataDir || draftIsDefault !== dataDirIsDefault;
      const autoOpenChanged = draftAutoOpen !== autoOpenFolder;

      if (dataDirChanged || autoOpenChanged) {
        const payload: {
          autoOpenFolder?: boolean;
          dataDir?: string;
        } = {};
        if (autoOpenChanged) payload.autoOpenFolder = draftAutoOpen;
        if (dataDirChanged) {
          payload.dataDir = draftIsDefault ? "" : draftDataDir;
        }
        const res = await window.asharekit.saveSettings(payload);
        if (!res?.ok) {
          message.error(res?.message || t("settings.dataDirSaveFailed"));
          return;
        }
        if (typeof res.autoOpenFolder === "boolean") onAutoOpenFolderChange(res.autoOpenFolder);
        if (res.dataDir) onDataDirChange(res.dataDir, Boolean(res.dataDirIsDefault));
      }

      onClose();
      message.success(t("settings.saved"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("settings.title")}
      open={open}
      onCancel={onClose}
      width={720}
      footer={[
        <Button key="cancel" onClick={onClose}>
          {t("common.cancel")}
        </Button>,
        <Button key="save" type="primary" loading={saving} onClick={() => void handleSave()}>
          {t("common.save")}
        </Button>
      ]}
    >
      <Space direction="vertical" size={18} className="w-full">
        <div>
          <div className="section-label mb-2">{t("settings.language")}</div>
          <ChoiceButtons<AppLocale>
            className="locale-choice-grid"
            value={locale}
            onChange={onLocaleChange}
            ariaLabel={t("settings.language")}
            options={APP_LOCALES.map((code) => ({
              value: code,
              label: LOCALE_META[code].label
            }))}
          />
        </div>

        <div>
          <div className="section-label mb-2">{t("settings.dataDir")}</div>
          <Text type="secondary" className="mb-2 block text-sm">
            {t("settings.dataDirHint")}
          </Text>
          <Input
            value={draftDataDir}
            readOnly
            className="font-mono text-sm"
            placeholder={defaultDataDir}
          />
          <Space className="mt-2" wrap>
            <Button loading={picking} onClick={() => void handleBrowse()}>
              {t("settings.dataDirBrowse")}
            </Button>
            <Button onClick={handleResetDataDir} disabled={draftIsDefault && draftDataDir === defaultDataDir}>
              {t("settings.dataDirReset")}
            </Button>
          </Space>
          <Text type="secondary" className="mt-2 block break-all text-xs">
            {t("settings.dataDirDefaultLabel")}: {defaultDataDir}
          </Text>
        </div>

        <Checkbox checked={draftAutoOpen} onChange={(e) => setDraftAutoOpen(e.target.checked)}>
          {t("settings.autoOpenFolder")}
        </Checkbox>
      </Space>
    </Modal>
  );
}
