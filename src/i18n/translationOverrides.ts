import type { AppLocale } from "./types";

/**
 * Context-sensitive strings that generic translation services often mistranslate.
 * These values describe stocks, not music singles, inventory, or supplements.
 */
const translationOverrides: Partial<Record<AppLocale, Record<string, string>>> = {
  "fr-FR": {
    "download.singleMode": "Action unique : {name}",
    "logContext.singleStock": "Action unique",
    "logContext.singlePrefix": "Action unique",
    "taskLogs.supplement": "Compléter les actions en échec",
    "taskLogs.supplementName": "Complément · {name}"
  },
  "it-IT": {
    "download.singleMode": "Azione singola: {name}",
    "logContext.singleStock": "Azione singola",
    "logContext.singlePrefix": "Azione singola",
    "taskLogs.supplement": "Completa azioni non riuscite",
    "taskLogs.supplementName": "Completamento · {name}"
  },
  "de-DE": {
    "download.singleMode": "Einzelaktie: {name}",
    "logContext.singleStock": "Einzelaktie",
    "logContext.singlePrefix": "Einzelaktie",
    "taskLogs.supplement": "Fehlgeschlagene Aktien nachladen",
    "taskLogs.supplementName": "Nachladen · {name}"
  },
  "es-ES": {
    "download.singleMode": "Acción única: {name}",
    "logContext.singleStock": "Acción única",
    "logContext.singlePrefix": "Acción única",
    "taskLogs.supplement": "Completar acciones fallidas",
    "taskLogs.supplementName": "Complemento · {name}",
    "layout.launch": "Iniciar descarga",
    "taskLogs.total": "Total"
  },
  "pt-BR": {
    "download.singleMode": "Ação única: {name}",
    "logContext.singleStock": "Ação única",
    "logContext.singlePrefix": "Ação única",
    "taskLogs.supplement": "Completar ações com falha",
    "taskLogs.supplementName": "Complemento · {name}"
  },
  "pt-PT": {
    "download.singleMode": "Ação única: {name}",
    "logContext.singleStock": "Ação única",
    "logContext.singlePrefix": "Ação única",
    "taskLogs.supplement": "Completar ações com falha",
    "taskLogs.supplementName": "Complemento · {name}"
  },
  "da-DK": {
    "download.singleMode": "Enkeltaktie: {name}",
    "logContext.singleStock": "Enkeltaktie",
    "logContext.singlePrefix": "Enkeltaktie",
    "taskLogs.supplement": "Fuldfør mislykkede aktier",
    "taskLogs.supplementName": "Fuldfør · {name}",
    "layout.launch": "Start overførsel",
    "download.start": "Download",
    "download.stop": "Stop",
    "watchlist.clearSearch": "Ryd søgning"
  },
  "uk-UA": {
    "download.singleMode": "Окрема акція: {name}",
    "logContext.singleStock": "Окрема акція",
    "logContext.singlePrefix": "Окрема акція",
    "taskLogs.supplement": "Доповнити невдалі акції",
    "taskLogs.supplementName": "Доповнення · {name}",
    "message.noDataReasonSingle": "Для {date} не отримано ринкових даних; можливо, папір призупинено, дата не є торговим днем або угод не було.",
    "message.noDataReasonRange": "З {start} по {end} не отримано ринкових даних; можливо, папір призупинено або в цьому діапазоні не було угод.",
    "message.taskFailedTitle": "Не вдалося виконати завдання завантаження",
    "message.downloadFailedTitle": "Деякі або всі завантаження не вдалися",
    "message.downloadStallRetryStarted": "Завантаження автоматично перезапущено",
    "message.downloadStallFailedTitle": "Час очікування завантаження вичерпано",
    "message.downloadStallFailedBody": "Після автоматичних повторних спроб прогресу все ще немає. Мережа може бути нестабільною, або поточне джерело даних недоступне. Спробуйте пізніше чи інше джерело даних (поточне: {provider}).",
    "message.downloadStallGiveUp": "Час очікування завантаження вичерпано, завдання зупинено. Перевірте мережу або спробуйте інше джерело даних.",
    "baostock.scheduleTitle": "Час оновлення денних даних BaoStock",
    "baostock.rangeIncludesToday": "Діапазон включає сьогодні: {reason}",
    "baostock.weekend": "У вихідні денні дані не публікуються. Використовуйте останній торговий день.",
    "baostock.dailyWait": "Денні бари публікуються близько 17:30; станом на {time} сьогоднішніх даних ще немає",
    "baostock.dailyReady": "Денні бари оновлено; дані за сьогодні доступні",
    "baostock.minuteWait": "Внутрішньоденні бари публікуються близько 20:00; станом на {time} сьогоднішніх даних ще немає",
    "baostock.minuteReady": "Внутрішньоденні бари оновлено; дані за сьогодні доступні",
    "baostock.countdownReady": "Скоро буде доступно",
    "baostock.countdownHours": "Приблизно через {h} год {m} хв",
    "baostock.countdownMinutes": "Приблизно через {m} хв",
    "baostock.countdownMinute": "Приблизно через 1 хв",
    "baostock.schedule.daily": "Торговий день, 17:30 — доступні денні бари",
    "baostock.schedule.adjust": "Торговий день, 18:00 — доступні коригувальні коефіцієнти",
    "baostock.schedule.minute": "Торговий день, 20:00 — доступні внутрішньоденні бари",
    "baostock.schedule.finance": "Наступний календарний день, 01:30 — інші фінансові звіти за попередній день",
    "baostock.schedule.weekly": "Субота, 17:30 — доступні тижневі бари",
    "baostock.schedule.monthly": "1-ше число місяця, 17:30 — доступні місячні бари за попередній місяць",
    "singleStock.hintFormats": "Підтримуються 600000, sh600000, sh.600000 або пошук за назвою",
    "watchlist.currentCount": "Акцій у поточній групі: {count}",
    "watchlist.clearSearch": "Очистити пошук",
    "watchlist.category": "Категорія акцій",
    "watchlist.inLeft": "Додано",
    "watchlist.groupNameRequired": "Введіть назву групи",
    "watchlist.groupNameExists": "Назва групи вже існує",
    "watchlist.atLeastOneGroup": "Залиште принаймні одну групу",
    "watchlist.listQueryFailed": "Не вдалося отримати список акцій",
    "watchlist.listQueryError": "Помилка отримання списку акцій: {error}",
    "watchlist.refreshFailed": "Не вдалося оновити",
    "watchlist.refreshDone": "Бібліотеку акцій оновлено: {count} акцій",
    "watchlist.refreshError": "Помилка оновлення: {error}"
  },
  "ru-RU": {
    "download.singleMode": "Отдельная акция: {name}",
    "logContext.singleStock": "Отдельная акция",
    "logContext.singlePrefix": "Отдельная акция",
    "taskLogs.supplement": "Дополнить неудачные акции",
    "taskLogs.supplementName": "Дополнение · {name}"
  },
  "bg-BG": {
    "download.singleMode": "Единична акция: {name}",
    "logContext.singleStock": "Единична акция",
    "logContext.singlePrefix": "Единична акция",
    "taskLogs.supplement": "Допълни неуспешните акции",
    "taskLogs.supplementName": "Допълнение · {name}"
  },
  "hu-HU": {
    "download.singleMode": "Egyedi részvény: {name}",
    "logContext.singleStock": "Egyedi részvény",
    "logContext.singlePrefix": "Egyedi részvény",
    "taskLogs.supplement": "Sikertelen részvények kiegészítése",
    "taskLogs.supplementName": "Kiegészítés · {name}"
  },
  "id-ID": {
    "download.singleMode": "Saham tunggal: {name}",
    "logContext.singleStock": "Saham tunggal",
    "logContext.singlePrefix": "Saham tunggal",
    "taskLogs.supplement": "Lengkapi saham yang gagal",
    "taskLogs.supplementName": "Pelengkap · {name}"
  },
  "tr-TR": {
    "download.singleMode": "Tek hisse: {name}",
    "logContext.singleStock": "Tek hisse",
    "logContext.singlePrefix": "Tek hisse",
    "taskLogs.supplement": "Başarısız hisseleri tamamla",
    "taskLogs.supplementName": "Tamamlama · {name}"
  },
  "el-GR": {
    "download.singleMode": "Μεμονωμένη μετοχή: {name}",
    "logContext.singleStock": "Μεμονωμένη μετοχή",
    "logContext.singlePrefix": "Μεμονωμένη μετοχή",
    "taskLogs.supplement": "Συμπλήρωση αποτυχημένων μετοχών",
    "taskLogs.supplementName": "Συμπλήρωση · {name}"
  },
  "no-NO": {
    "download.singleMode": "Enkeltaksje: {name}",
    "logContext.singleStock": "Enkeltaksje",
    "logContext.singlePrefix": "Enkeltaksje",
    "taskLogs.supplement": "Fullfør mislykkede aksjer",
    "taskLogs.supplementName": "Fullføring · {name}"
  },
  "cs-CZ": {
    "download.singleMode": "Jednotlivá akcie: {name}",
    "logContext.singleStock": "Jednotlivá akcie",
    "logContext.singlePrefix": "Jednotlivá akcie",
    "taskLogs.supplement": "Doplnit neúspěšné akcie",
    "taskLogs.supplementName": "Doplnění · {name}"
  },
  "ja-JP": {
    "download.singleMode": "個別銘柄：{name}",
    "logContext.singleStock": "個別銘柄",
    "logContext.singlePrefix": "個別銘柄",
    "taskLogs.supplement": "失敗した銘柄を補完",
    "taskLogs.supplementName": "補完 · {name}"
  },
  "pl-PL": {
    "download.singleMode": "Pojedyncza akcja: {name}",
    "logContext.singleStock": "Pojedyncza akcja",
    "logContext.singlePrefix": "Pojedyncza akcja",
    "taskLogs.supplement": "Uzupełnij nieudane akcje",
    "taskLogs.supplementName": "Uzupełnienie · {name}"
  },
  "th-TH": {
    "download.singleMode": "หุ้นเดียว: {name}",
    "logContext.singleStock": "หุ้นเดียว",
    "logContext.singlePrefix": "หุ้นเดียว",
    "taskLogs.supplement": "เติมหุ้นที่ล้มเหลว",
    "taskLogs.supplementName": "เติมเต็ม · {name}"
  },
  "sv-SE": {
    "download.singleMode": "Enskild aktie: {name}",
    "logContext.singleStock": "Enskild aktie",
    "logContext.singlePrefix": "Enskild aktie",
    "taskLogs.supplement": "Komplettera misslyckade aktier",
    "taskLogs.supplementName": "Komplettering · {name}"
  },
  "zh-TW": {
    "download.singleMode": "單股模式：{name}",
    "logContext.singleStock": "單隻股票",
    "logContext.singlePrefix": "單股",
    "taskLogs.supplement": "補齊失敗股票",
    "taskLogs.supplementName": "補充失敗 · {name}"
  },
  "ro-RO": {
    "download.singleMode": "Acțiune individuală: {name}",
    "logContext.singleStock": "Acțiune individuală",
    "logContext.singlePrefix": "Acțiune individuală",
    "taskLogs.supplement": "Completează acțiunile eșuate",
    "taskLogs.supplementName": "Completare · {name}"
  },
  "fi-FI": {
    "download.singleMode": "Yksittäinen osake: {name}",
    "logContext.singleStock": "Yksittäinen osake",
    "logContext.singlePrefix": "Yksittäinen osake",
    "taskLogs.supplement": "Täydennä epäonnistuneet osakkeet",
    "taskLogs.supplementName": "Täydennys · {name}"
  },
  "nl-NL": {
    "download.singleMode": "Enkel aandeel: {name}",
    "logContext.singleStock": "Enkel aandeel",
    "logContext.singlePrefix": "Enkel aandeel",
    "taskLogs.supplement": "Mislukte aandelen aanvullen",
    "taskLogs.supplementName": "Aanvulling · {name}",
    "layout.launch": "Download starten",
    "download.watchlistConfig": "Volglijst"
  },
  "es-419": {
    "download.singleMode": "Acción individual: {name}",
    "logContext.singleStock": "Acción individual",
    "logContext.singlePrefix": "Acción individual",
    "taskLogs.supplement": "Completar acciones fallidas",
    "taskLogs.supplementName": "Complemento · {name}"
  },
  "vi-VN": {
    "download.singleMode": "Cổ phiếu riêng lẻ: {name}",
    "logContext.singleStock": "Cổ phiếu riêng lẻ",
    "logContext.singlePrefix": "Cổ phiếu riêng lẻ",
    "taskLogs.supplement": "Bổ sung cổ phiếu thất bại",
    "taskLogs.supplementName": "Bổ sung · {name}"
  },
  "ar-SA": {
    "download.singleMode": "سهم فردي: {name}",
    "logContext.singleStock": "سهم فردي",
    "logContext.singlePrefix": "سهم فردي",
    "taskLogs.supplement": "استكمال الأسهم الفاشلة",
    "taskLogs.supplementName": "استكمال · {name}"
  },
  "ko-KR": {
    "download.singleMode": "개별 주식: {name}",
    "logContext.singleStock": "개별 주식",
    "logContext.singlePrefix": "개별 주식",
    "taskLogs.supplement": "실패한 주식 보완",
    "taskLogs.supplementName": "보완 · {name}"
  },
  "ms-MY": {
    "download.singleMode": "Saham tunggal: {name}",
    "logContext.singleStock": "Saham tunggal",
    "logContext.singlePrefix": "Saham tunggal",
    "taskLogs.supplement": "Lengkapi saham yang gagal",
    "taskLogs.supplementName": "Pelengkap · {name}"
  }
};

export default translationOverrides;
