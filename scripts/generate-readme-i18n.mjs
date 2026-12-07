import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = join(root, "docs", "i18n");
const repository = "https://github.com/jiaomanyu1/AShareKit";
const portableZip = `${repository}/releases/latest/download/AShareKit-v0.2.0-win64-portable.zip`;

const locales = [
  {
    code: "en-US",
    label: "English",
    allLanguages: "All languages",
    tagline: "A Windows desktop tool for downloading historical A-share market data.",
    description:
      "AShareKit uses BaoStock to download daily and intraday K-line data. It includes independent task logs, resume and retry controls, watchlists, custom dates, and CSV export.",
    featuresTitle: "Key features",
    features: [
      "BaoStock data source with daily, 5, 15, 30, and 60-minute K-lines.",
      "Independent logs for every task, plus resume, failed-data retry, rename, and delete.",
      "Watchlists, custom date ranges, UTF-8 BOM CSV export, and 31 interface languages."
    ],
    quickTitle: "Quick start",
    quick: [
      "Open Releases and download the latest Windows portable ZIP.",
      "Extract the archive and run AShareKit.exe. Python and Node.js are not required."
    ],
    disclaimer:
      "For learning and technical research only. This is not investment advice; official exchange and data-provider information prevails.",
    fullDocs: "Read the full Simplified Chinese documentation"
  },
  {
    code: "fr-FR",
    label: "Français",
    allLanguages: "Toutes les langues",
    tagline: "Un outil de bureau Windows pour télécharger l'historique des données du marché A-share.",
    description:
      "AShareKit utilise BaoStock pour télécharger des données K-line quotidiennes et intrajournalières. Il comprend des journaux de tâches indépendants, la reprise et les nouvelles tentatives, des listes de suivi, des dates personnalisées et l'export CSV.",
    featuresTitle: "Fonctions principales",
    features: [
      "Source BaoStock avec K-lines quotidiennes et en 5, 15, 30 et 60 minutes.",
      "Journaux indépendants pour chaque tâche, avec reprise, nouvelle tentative des données en échec, renommage et suppression.",
      "Listes de suivi, plages de dates personnalisées, export CSV UTF-8 BOM et 31 langues d'interface."
    ],
    quickTitle: "Démarrage rapide",
    quick: [
      "Ouvrez Releases et téléchargez la dernière archive portable Windows.",
      "Extrayez l'archive et lancez AShareKit.exe. Python et Node.js ne sont pas nécessaires."
    ],
    disclaimer:
      "À des fins d'apprentissage et de recherche technique uniquement. Ceci ne constitue pas un conseil en investissement ; les informations officielles des bourses et des fournisseurs de données prévalent.",
    fullDocs: "Lire la documentation complète en chinois simplifié"
  },
  {
    code: "it-IT",
    label: "Italiano",
    allLanguages: "Tutte le lingue",
    tagline: "Uno strumento desktop Windows per scaricare lo storico dei dati del mercato A-share.",
    description:
      "AShareKit usa BaoStock per scaricare dati K-line giornalieri e intraday. Include log separati per ogni attività, ripresa e nuovi tentativi, watchlist, date personalizzate ed esportazione CSV.",
    featuresTitle: "Funzioni principali",
    features: [
      "Fonte dati BaoStock con K-line giornaliere e a 5, 15, 30 e 60 minuti.",
      "Log separati per ogni attività, con ripresa, nuovo tentativo sui dati non riusciti, rinomina ed eliminazione.",
      "Watchlist, intervalli di date personalizzati, esportazione CSV UTF-8 BOM e 31 lingue dell'interfaccia."
    ],
    quickTitle: "Avvio rapido",
    quick: [
      "Apri Releases e scarica l'ultimo archivio portatile per Windows.",
      "Estrai l'archivio e avvia AShareKit.exe. Python e Node.js non sono necessari."
    ],
    disclaimer:
      "Solo per apprendimento e ricerca tecnica. Non costituisce consulenza finanziaria; prevalgono le informazioni ufficiali di borse e fornitori di dati.",
    fullDocs: "Leggi la documentazione completa in cinese semplificato"
  },
  {
    code: "de-DE",
    label: "Deutsch",
    allLanguages: "Alle Sprachen",
    tagline: "Ein Windows-Desktop-Tool zum Herunterladen historischer A-Aktien-Marktdaten.",
    description:
      "AShareKit lädt mit BaoStock tägliche und untertägige K-Linien-Daten herunter. Enthalten sind eigene Aufgabenprotokolle, Fortsetzen und erneutes Versuchen, Watchlists, benutzerdefinierte Daten und CSV-Export.",
    featuresTitle: "Hauptfunktionen",
    features: [
      "BaoStock-Datenquelle mit täglichen sowie 5-, 15-, 30- und 60-Minuten-K-Linien.",
      "Eigenes Protokoll für jede Aufgabe sowie Fortsetzen, Wiederholen fehlgeschlagener Daten, Umbenennen und Löschen.",
      "Watchlists, benutzerdefinierte Datumsbereiche, CSV-Export mit UTF-8 BOM und 31 Oberflächensprachen."
    ],
    quickTitle: "Schnellstart",
    quick: [
      "Öffnen Sie Releases und laden Sie das neueste portable Windows-Archiv herunter.",
      "Entpacken Sie das Archiv und starten Sie AShareKit.exe. Python und Node.js sind nicht erforderlich."
    ],
    disclaimer:
      "Nur für Lern- und technische Forschungszwecke. Dies ist keine Anlageberatung; offizielle Informationen von Börsen und Datenanbietern haben Vorrang.",
    fullDocs: "Vollständige Dokumentation auf vereinfachtem Chinesisch lesen"
  },
  {
    code: "es-ES",
    label: "Español",
    allLanguages: "Todos los idiomas",
    tagline: "Una herramienta de escritorio para Windows que descarga el historial del mercado A-share.",
    description:
      "AShareKit usa BaoStock para descargar datos K-line diarios e intradía. Incluye registros independientes por tarea, reanudación y reintentos, listas de seguimiento, fechas personalizadas y exportación CSV.",
    featuresTitle: "Funciones principales",
    features: [
      "Fuente BaoStock con K-lines diarios y de 5, 15, 30 y 60 minutos.",
      "Registros independientes para cada tarea, además de reanudar, reintentar datos fallidos, renombrar y eliminar.",
      "Listas de seguimiento, rangos de fechas personalizados, exportación CSV UTF-8 BOM y 31 idiomas de interfaz."
    ],
    quickTitle: "Inicio rápido",
    quick: [
      "Abra Releases y descargue el último ZIP portátil para Windows.",
      "Extraiga el archivo y ejecute AShareKit.exe. No se requieren Python ni Node.js."
    ],
    disclaimer:
      "Solo para aprendizaje e investigación técnica. No constituye asesoramiento de inversión; prevalece la información oficial de las bolsas y los proveedores de datos.",
    fullDocs: "Leer la documentación completa en chino simplificado"
  },
  {
    code: "da-DK",
    label: "Dansk",
    allLanguages: "Alle sprog",
    tagline: "Et Windows-skrivebordsværktøj til download af historiske A-share-markedsdata.",
    description:
      "AShareKit bruger BaoStock til at downloade daglige og intradag K-line-data. Det indeholder separate opgavelogs, fortsæt og prøv igen, overvågningslister, brugerdefinerede datoer og CSV-eksport.",
    featuresTitle: "Hovedfunktioner",
    features: [
      "BaoStock-datakilde med daglige K-lines samt 5, 15, 30 og 60 minutters K-lines.",
      "Separate logs for hver opgave samt fortsæt, prøv mislykkede data igen, omdøb og slet.",
      "Overvågningslister, brugerdefinerede datointervaller, CSV-eksport med UTF-8 BOM og 31 grænsefladesprog."
    ],
    quickTitle: "Hurtig start",
    quick: [
      "Åbn Releases, og download det nyeste portable Windows-arkiv.",
      "Udpak arkivet, og start AShareKit.exe. Python og Node.js er ikke nødvendige."
    ],
    disclaimer:
      "Kun til læring og teknisk undersøgelse. Dette er ikke investeringsrådgivning; officielle oplysninger fra børser og dataleverandører har forrang.",
    fullDocs: "Læs den komplette dokumentation på forenklet kinesisk"
  },
  {
    code: "uk-UA",
    label: "Українська",
    allLanguages: "Усі мови",
    tagline: "Настільний інструмент Windows для завантаження історичних даних ринку A-share.",
    description:
      "AShareKit використовує BaoStock для завантаження денних та внутрішньоденних даних K-line. Доступні окремі журнали завдань, продовження й повторні спроби, списки спостереження, власні дати та експорт CSV.",
    featuresTitle: "Основні функції",
    features: [
      "Джерело BaoStock з денними K-line та K-line за 5, 15, 30 і 60 хвилин.",
      "Окремий журнал для кожного завдання, а також продовження, повтор невдалих даних, перейменування й видалення.",
      "Списки спостереження, власні діапазони дат, експорт CSV UTF-8 BOM і 31 мова інтерфейсу."
    ],
    quickTitle: "Швидкий старт",
    quick: [
      "Відкрийте Releases і завантажте останній портативний архів для Windows.",
      "Розпакуйте архів і запустіть AShareKit.exe. Python і Node.js не потрібні."
    ],
    disclaimer:
      "Лише для навчання та технічного дослідження. Це не інвестиційна порада; офіційна інформація бірж і постачальників даних має перевагу.",
    fullDocs: "Читати повну документацію спрощеною китайською"
  },
  {
    code: "ru-RU",
    label: "Русский",
    allLanguages: "Все языки",
    tagline: "Настольный инструмент Windows для загрузки исторических данных рынка A-share.",
    description:
      "AShareKit использует BaoStock для загрузки дневных и внутридневных данных K-line. Доступны отдельные журналы задач, продолжение и повторные попытки, списки наблюдения, произвольные даты и экспорт CSV.",
    featuresTitle: "Основные функции",
    features: [
      "Источник BaoStock с дневными K-line и K-line за 5, 15, 30 и 60 минут.",
      "Отдельный журнал для каждой задачи, а также продолжение, повтор неудачных данных, переименование и удаление.",
      "Списки наблюдения, произвольные диапазоны дат, экспорт CSV UTF-8 BOM и 31 язык интерфейса."
    ],
    quickTitle: "Быстрый старт",
    quick: [
      "Откройте Releases и загрузите последний портативный архив для Windows.",
      "Распакуйте архив и запустите AShareKit.exe. Python и Node.js не требуются."
    ],
    disclaimer:
      "Только для обучения и технических исследований. Это не инвестиционная рекомендация; официальная информация бирж и поставщиков данных имеет приоритет.",
    fullDocs: "Читать полную документацию на упрощённом китайском"
  },
  {
    code: "bg-BG",
    label: "Български",
    allLanguages: "Всички езици",
    tagline: "Инструмент за Windows за изтегляне на исторически данни от пазара A-share.",
    description:
      "AShareKit използва BaoStock за изтегляне на дневни и вътрешнодневни K-line данни. Включва отделни журнали за задачи, продължаване и повторни опити, списъци за наблюдение, собствени дати и CSV експорт.",
    featuresTitle: "Основни функции",
    features: [
      "Източник BaoStock с дневни K-line и K-line за 5, 15, 30 и 60 минути.",
      "Отделен журнал за всяка задача, както и продължаване, повторен опит за неуспешни данни, преименуване и изтриване.",
      "Списъци за наблюдение, собствени периоди от дати, CSV експорт с UTF-8 BOM и 31 езика на интерфейса."
    ],
    quickTitle: "Бърз старт",
    quick: [
      "Отворете Releases и изтеглете най-новия преносим Windows архив.",
      "Разопаковайте архива и стартирайте AShareKit.exe. Python и Node.js не са необходими."
    ],
    disclaimer:
      "Само за обучение и технически изследвания. Това не е инвестиционен съвет; официалната информация от борсите и доставчиците на данни има предимство.",
    fullDocs: "Прочетете пълната документация на опростен китайски"
  },
  {
    code: "hu-HU",
    label: "Magyar",
    allLanguages: "Minden nyelv",
    tagline: "Windows asztali eszköz az A-share piac történeti adatainak letöltéséhez.",
    description:
      "Az AShareKit a BaoStock szolgáltatást használja napi és napon belüli K-line adatok letöltéséhez. Feladatnaplókat, folytatást és újrapróbálást, figyelőlistákat, egyéni dátumokat és CSV-exportot kínál.",
    featuresTitle: "Fő funkciók",
    features: [
      "BaoStock adatforrás napi, valamint 5, 15, 30 és 60 perces K-line adatokkal.",
      "Külön napló minden feladathoz, valamint folytatás, sikertelen adatok újrapróbálása, átnevezés és törlés.",
      "Figyelőlisták, egyéni dátumtartományok, UTF-8 BOM CSV-export és 31 felületi nyelv."
    ],
    quickTitle: "Gyors indítás",
    quick: [
      "Nyissa meg a Releases oldalt, és töltse le a legújabb hordozható Windows-archívumot.",
      "Csomagolja ki az archívumot, és indítsa el az AShareKit.exe fájlt. Python és Node.js nem szükséges."
    ],
    disclaimer:
      "Kizárólag tanulási és műszaki kutatási célra. Ez nem befektetési tanács; a tőzsdék és adatszolgáltatók hivatalos információi élveznek elsőbbséget.",
    fullDocs: "A teljes dokumentáció elolvasása egyszerűsített kínai nyelven"
  },
  {
    code: "id-ID",
    label: "Bahasa Indonesia",
    allLanguages: "Semua bahasa",
    tagline: "Alat desktop Windows untuk mengunduh data historis pasar A-share.",
    description:
      "AShareKit menggunakan BaoStock untuk mengunduh data K-line harian dan intraday. Aplikasi ini menyediakan log tugas terpisah, lanjutkan dan coba ulang, daftar pantau, tanggal kustom, serta ekspor CSV.",
    featuresTitle: "Fitur utama",
    features: [
      "Sumber data BaoStock dengan K-line harian serta 5, 15, 30, dan 60 menit.",
      "Log terpisah untuk setiap tugas, ditambah lanjutkan, coba ulang data gagal, ganti nama, dan hapus.",
      "Daftar pantau, rentang tanggal kustom, ekspor CSV UTF-8 BOM, dan 31 bahasa antarmuka."
    ],
    quickTitle: "Mulai cepat",
    quick: [
      "Buka Releases dan unduh arsip portabel Windows terbaru.",
      "Ekstrak arsip dan jalankan AShareKit.exe. Python dan Node.js tidak diperlukan."
    ],
    disclaimer:
      "Hanya untuk pembelajaran dan penelitian teknis. Ini bukan nasihat investasi; informasi resmi dari bursa dan penyedia data yang berlaku.",
    fullDocs: "Baca dokumentasi lengkap dalam bahasa Mandarin Sederhana"
  },
  {
    code: "tr-TR",
    label: "Türkçe",
    allLanguages: "Tüm diller",
    tagline: "A-share piyasası geçmiş verilerini indirmek için bir Windows masaüstü aracı.",
    description:
      "AShareKit, günlük ve gün içi K-line verilerini indirmek için BaoStock kullanır. Bağımsız görev günlükleri, devam etme ve yeniden deneme, izleme listeleri, özel tarihler ve CSV dışa aktarma sunar.",
    featuresTitle: "Temel özellikler",
    features: [
      "Günlük ve 5, 15, 30, 60 dakikalık K-line verileriyle BaoStock kaynağı.",
      "Her görev için bağımsız günlük; devam etme, başarısız verileri yeniden deneme, yeniden adlandırma ve silme.",
      "İzleme listeleri, özel tarih aralıkları, UTF-8 BOM CSV dışa aktarma ve 31 arayüz dili."
    ],
    quickTitle: "Hızlı başlangıç",
    quick: [
      "Releases sayfasını açın ve en son taşınabilir Windows arşivini indirin.",
      "Arşivi çıkarın ve AShareKit.exe dosyasını çalıştırın. Python ve Node.js gerekmez."
    ],
    disclaimer:
      "Yalnızca öğrenme ve teknik araştırma içindir. Yatırım tavsiyesi değildir; borsaların ve veri sağlayıcıların resmi bilgileri geçerlidir.",
    fullDocs: "Tam belgeleri Basitleştirilmiş Çince olarak okuyun"
  },
  {
    code: "el-GR",
    label: "Ελληνικά",
    allLanguages: "Όλες οι γλώσσες",
    tagline: "Εργαλείο επιφάνειας εργασίας Windows για λήψη ιστορικών δεδομένων της αγοράς A-share.",
    description:
      "Το AShareKit χρησιμοποιεί το BaoStock για λήψη ημερήσιων και ενδοημερήσιων δεδομένων K-line. Περιλαμβάνει ξεχωριστά αρχεία εργασιών, συνέχιση και επανάληψη, λίστες παρακολούθησης, προσαρμοσμένες ημερομηνίες και εξαγωγή CSV.",
    featuresTitle: "Βασικές λειτουργίες",
    features: [
      "Πηγή BaoStock με ημερήσια K-line και K-line 5, 15, 30 και 60 λεπτών.",
      "Ξεχωριστό αρχείο για κάθε εργασία, μαζί με συνέχιση, επανάληψη αποτυχημένων δεδομένων, μετονομασία και διαγραφή.",
      "Λίστες παρακολούθησης, προσαρμοσμένα εύρη ημερομηνιών, εξαγωγή CSV UTF-8 BOM και 31 γλώσσες διεπαφής."
    ],
    quickTitle: "Γρήγορη εκκίνηση",
    quick: [
      "Ανοίξτε το Releases και κατεβάστε το πιο πρόσφατο φορητό αρχείο Windows.",
      "Αποσυμπιέστε το αρχείο και εκτελέστε το AShareKit.exe. Δεν απαιτούνται Python και Node.js."
    ],
    disclaimer:
      "Μόνο για μάθηση και τεχνική έρευνα. Δεν αποτελεί επενδυτική συμβουλή; υπερισχύουν οι επίσημες πληροφορίες των χρηματιστηρίων και των παρόχων δεδομένων.",
    fullDocs: "Διαβάστε την πλήρη τεκμηρίωση στα Απλοποιημένα Κινεζικά"
  },
  {
    code: "no-NO",
    label: "Norsk",
    allLanguages: "Alle språk",
    tagline: "Et Windows-skrivebordsverktøy for nedlasting av historiske A-share-markedsdata.",
    description:
      "AShareKit bruker BaoStock til å laste ned daglige og intradag K-line-data. Det har separate oppgavelogger, fortsett og prøv på nytt, overvåkningslister, egendefinerte datoer og CSV-eksport.",
    featuresTitle: "Hovedfunksjoner",
    features: [
      "BaoStock-datakilde med daglige K-lines og K-lines for 5, 15, 30 og 60 minutter.",
      "Egen logg for hver oppgave, samt fortsett, prøv mislykkede data på nytt, gi nytt navn og slett.",
      "Overvåkningslister, egendefinerte datointervaller, CSV-eksport med UTF-8 BOM og 31 grensesnittspråk."
    ],
    quickTitle: "Hurtigstart",
    quick: [
      "Åpne Releases og last ned den nyeste portable Windows-arkivene.",
      "Pakk ut arkivet og start AShareKit.exe. Python og Node.js er ikke nødvendig."
    ],
    disclaimer:
      "Kun for læring og teknisk forskning. Dette er ikke investeringsrådgivning; offisiell informasjon fra børser og dataleverandører gjelder.",
    fullDocs: "Les hele dokumentasjonen på forenklet kinesisk"
  },
  {
    code: "cs-CZ",
    label: "Čeština",
    allLanguages: "Všechny jazyky",
    tagline: "Nástroj pro Windows ke stahování historických dat trhu A-share.",
    description:
      "AShareKit používá BaoStock ke stahování denních a intradenních dat K-line. Nabízí samostatné protokoly úloh, pokračování a opakování, seznamy sledovaných akcií, vlastní data a export CSV.",
    featuresTitle: "Hlavní funkce",
    features: [
      "Zdroj BaoStock s denními K-line a K-line za 5, 15, 30 a 60 minut.",
      "Samostatný protokol pro každou úlohu, včetně pokračování, opakování neúspěšných dat, přejmenování a odstranění.",
      "Seznamy sledovaných akcií, vlastní rozsahy dat, export CSV UTF-8 BOM a 31 jazyků rozhraní."
    ],
    quickTitle: "Rychlý start",
    quick: [
      "Otevřete Releases a stáhněte nejnovější přenosný archiv pro Windows.",
      "Rozbalte archiv a spusťte AShareKit.exe. Python a Node.js nejsou potřeba."
    ],
    disclaimer:
      "Pouze pro učení a technický výzkum. Nejde o investiční doporučení; rozhodující jsou oficiální informace burz a poskytovatelů dat.",
    fullDocs: "Přečíst úplnou dokumentaci ve zjednodušené čínštině"
  },
  {
    code: "ja-JP",
    label: "日本語",
    allLanguages: "すべての言語",
    tagline: "A株市場の過去データをダウンロードするWindowsデスクトップツールです。",
    description:
      "AShareKitはBaoStockを使用して日足および分足のK-lineデータをダウンロードします。タスクごとの独立ログ、再開と再試行、ウォッチリスト、日付のカスタマイズ、CSV出力に対応します。",
    featuresTitle: "主な機能",
    features: [
      "BaoStockデータソースを使用し、日足と5分足、15分足、30分足、60分足に対応。",
      "各タスクに独立したログを生成し、再開、失敗データの再試行、名前変更、削除が可能。",
      "ウォッチリスト、カスタム日付範囲、UTF-8 BOMのCSV出力、31言語のインターフェース。"
    ],
    quickTitle: "クイックスタート",
    quick: [
      "Releasesを開き、最新のWindowsポータブル版ZIPをダウンロードします。",
      "ZIPを展開してAShareKit.exeを起動します。PythonとNode.jsは不要です。"
    ],
    disclaimer:
      "学習および技術研究のみを目的としています。投資助言ではありません。取引所およびデータ提供元の公式情報が優先されます。",
    fullDocs: "簡体字中国語の完全なドキュメントを読む"
  },
  {
    code: "pl-PL",
    label: "Polski",
    allLanguages: "Wszystkie języki",
    tagline: "Narzędzie desktopowe dla Windows do pobierania historycznych danych rynku A-share.",
    description:
      "AShareKit korzysta z BaoStock do pobierania dziennych i śróddziennych danych K-line. Zawiera osobne dzienniki zadań, wznawianie i ponawianie, listy obserwowanych akcji, własne daty oraz eksport CSV.",
    featuresTitle: "Najważniejsze funkcje",
    features: [
      "Źródło BaoStock z dziennymi K-line oraz K-line 5, 15, 30 i 60 minut.",
      "Osobny dziennik każdego zadania, a także wznawianie, ponawianie nieudanych danych, zmiana nazwy i usuwanie.",
      "Listy obserwowanych akcji, własne zakresy dat, eksport CSV UTF-8 BOM i 31 języków interfejsu."
    ],
    quickTitle: "Szybki start",
    quick: [
      "Otwórz Releases i pobierz najnowsze przenośne archiwum dla Windows.",
      "Rozpakuj archiwum i uruchom AShareKit.exe. Python i Node.js nie są wymagane."
    ],
    disclaimer:
      "Wyłącznie do nauki i badań technicznych. To nie jest porada inwestycyjna; obowiązują oficjalne informacje giełd i dostawców danych.",
    fullDocs: "Przeczytaj pełną dokumentację w uproszczonym chińskim"
  },
  {
    code: "th-TH",
    label: "ไทย",
    allLanguages: "ทุกภาษา",
    tagline: "เครื่องมือเดสก์ท็อป Windows สำหรับดาวน์โหลดข้อมูลย้อนหลังของตลาด A-share",
    description:
      "AShareKit ใช้ BaoStock ดาวน์โหลดข้อมูล K-line รายวันและระหว่างวัน พร้อมบันทึกงานแยกกัน การทำงานต่อและการลองใหม่ รายการเฝ้าดู วันที่กำหนดเอง และการส่งออก CSV",
    featuresTitle: "คุณสมบัติหลัก",
    features: [
      "แหล่งข้อมูล BaoStock พร้อม K-line รายวันและ 5, 15, 30 และ 60 นาที",
      "บันทึกแยกสำหรับแต่ละงาน พร้อมทำงานต่อ ลองข้อมูลที่ล้มเหลวอีกครั้ง เปลี่ยนชื่อ และลบ",
      "รายการเฝ้าดู ช่วงวันที่กำหนดเอง ส่งออก CSV แบบ UTF-8 BOM และอินเทอร์เฟซ 31 ภาษา"
    ],
    quickTitle: "เริ่มต้นอย่างรวดเร็ว",
    quick: [
      "เปิด Releases และดาวน์โหลด ZIP แบบพกพาสำหรับ Windows ล่าสุด",
      "แตกไฟล์และเปิด AShareKit.exe ไม่ต้องติดตั้ง Python หรือ Node.js"
    ],
    disclaimer:
      "สำหรับการเรียนรู้และวิจัยทางเทคนิคเท่านั้น ไม่ใช่คำแนะนำการลงทุน ข้อมูลอย่างเป็นทางการจากตลาดหลักทรัพย์และผู้ให้บริการข้อมูลถือเป็นหลัก",
    fullDocs: "อ่านเอกสารฉบับเต็มในภาษาจีนตัวย่อ"
  },
  {
    code: "sv-SE",
    label: "Svenska",
    allLanguages: "Alla språk",
    tagline: "Ett Windows-skrivbordsverktyg för att ladda ned historiska A-share-marknadsdata.",
    description:
      "AShareKit använder BaoStock för att ladda ned dagliga och intradagliga K-line-data. Det finns separata uppgiftsloggar, återuppta och försök igen, bevakningslistor, anpassade datum och CSV-export.",
    featuresTitle: "Huvudfunktioner",
    features: [
      "BaoStock-datakälla med dagliga K-lines samt K-lines för 5, 15, 30 och 60 minuter.",
      "Separat logg för varje uppgift samt återuppta, försök igen med misslyckade data, byt namn och radera.",
      "Bevakningslistor, anpassade datumintervall, CSV-export med UTF-8 BOM och 31 gränssnittsspråk."
    ],
    quickTitle: "Snabbstart",
    quick: [
      "Öppna Releases och ladda ned det senaste portabla Windows-arkivet.",
      "Packa upp arkivet och starta AShareKit.exe. Python och Node.js krävs inte."
    ],
    disclaimer:
      "Endast för lärande och teknisk forskning. Detta är inte investeringsrådgivning; officiell information från börser och dataleverantörer gäller.",
    fullDocs: "Läs den fullständiga dokumentationen på förenklad kinesiska"
  },
  {
    code: "zh-TW",
    label: "繁體中文",
    allLanguages: "所有語言",
    tagline: "用於下載 A 股歷史行情資料的 Windows 桌面工具。",
    description:
      "AShareKit 使用 BaoStock 下載日線與分鐘線 K 線資料，提供獨立任務日誌、繼續與重試、自選股、自訂日期及 CSV 匯出。",
    featuresTitle: "主要功能",
    features: [
      "使用 BaoStock 資料源，支援日線及 5、15、30、60 分鐘 K 線。",
      "每個任務都有獨立日誌，並可繼續任務、重試失敗資料、重新命名及刪除。",
      "支援自選股、自訂日期範圍、UTF-8 BOM CSV 匯出及 31 種介面語言。"
    ],
    quickTitle: "快速開始",
    quick: [
      "開啟 Releases，下載最新的 Windows 可攜版 ZIP。",
      "解壓縮後執行 AShareKit.exe，不需要安裝 Python 或 Node.js。"
    ],
    disclaimer:
      "僅供學習與技術研究使用，不構成投資建議；請以交易所及資料服務商的正式資訊為準。",
    fullDocs: "閱讀完整簡體中文說明"
  },
  {
    code: "ro-RO",
    label: "Română",
    allLanguages: "Toate limbile",
    tagline: "Un instrument desktop Windows pentru descărcarea datelor istorice ale pieței A-share.",
    description:
      "AShareKit folosește BaoStock pentru a descărca date K-line zilnice și intrazilnice. Include jurnale separate pentru sarcini, reluare și reîncercare, liste de urmărire, date personalizate și export CSV.",
    featuresTitle: "Funcții principale",
    features: [
      "Sursă BaoStock cu K-line zilnice și K-line de 5, 15, 30 și 60 de minute.",
      "Jurnal separat pentru fiecare sarcină, plus reluare, reîncercare pentru datele eșuate, redenumire și ștergere.",
      "Liste de urmărire, intervale de date personalizate, export CSV UTF-8 BOM și 31 de limbi pentru interfață."
    ],
    quickTitle: "Pornire rapidă",
    quick: [
      "Deschideți Releases și descărcați cea mai recentă arhivă portabilă pentru Windows.",
      "Extrageți arhiva și rulați AShareKit.exe. Python și Node.js nu sunt necesare."
    ],
    disclaimer:
      "Numai pentru învățare și cercetare tehnică. Acesta nu este sfat de investiții; informațiile oficiale ale burselor și furnizorilor de date au prioritate.",
    fullDocs: "Citiți documentația completă în chineză simplificată"
  },
  {
    code: "fi-FI",
    label: "Suomi",
    allLanguages: "Kaikki kielet",
    tagline: "Windows-työpöytätyökalu A-share-markkinan historiatietojen lataamiseen.",
    description:
      "AShareKit käyttää BaoStockia päivittäisten ja päivänsisäisten K-line-tietojen lataamiseen. Siinä on erilliset tehtävälokit, jatkaminen ja uudelleenyritys, seurantalistat, mukautetut päivämäärät ja CSV-vienti.",
    featuresTitle: "Tärkeimmät ominaisuudet",
    features: [
      "BaoStock-tietolähde päivittäisillä sekä 5, 15, 30 ja 60 minuutin K-line-tiedoilla.",
      "Erillinen loki jokaiselle tehtävälle sekä jatkaminen, epäonnistuneiden tietojen uudelleenyritys, uudelleennimeäminen ja poistaminen.",
      "Seurantalistat, mukautetut päivämääräväli, UTF-8 BOM CSV-vienti ja 31 käyttöliittymäkieltä."
    ],
    quickTitle: "Pika-aloitus",
    quick: [
      "Avaa Releases ja lataa uusin kannettava Windows-arkisto.",
      "Pura arkisto ja käynnistä AShareKit.exe. Pythonia ja Node.js:ää ei tarvita."
    ],
    disclaimer:
      "Vain oppimiseen ja tekniseen tutkimukseen. Tämä ei ole sijoitusneuvontaa; pörssien ja tietopalvelujen viralliset tiedot ovat ensisijaisia.",
    fullDocs: "Lue täydellinen dokumentaatio yksinkertaistetulla kiinalla"
  },
  {
    code: "nl-NL",
    label: "Nederlands",
    allLanguages: "Alle talen",
    tagline: "Een Windows-desktoptool voor het downloaden van historische A-share-marktgegevens.",
    description:
      "AShareKit gebruikt BaoStock voor dagelijkse en intraday K-line-gegevens. Het biedt aparte taaklogboeken, hervatten en opnieuw proberen, watchlists, aangepaste datums en CSV-export.",
    featuresTitle: "Belangrijkste functies",
    features: [
      "BaoStock-databron met dagelijkse K-lines en K-lines van 5, 15, 30 en 60 minuten.",
      "Een apart logboek per taak, plus hervatten, mislukte gegevens opnieuw proberen, hernoemen en verwijderen.",
      "Watchlists, aangepaste datumbereiken, CSV-export met UTF-8 BOM en 31 interfacetalen."
    ],
    quickTitle: "Snel starten",
    quick: [
      "Open Releases en download het nieuwste draagbare Windows-archief.",
      "Pak het archief uit en start AShareKit.exe. Python en Node.js zijn niet nodig."
    ],
    disclaimer:
      "Alleen voor leren en technisch onderzoek. Dit is geen beleggingsadvies; officiële informatie van beurzen en dataleveranciers prevaleert.",
    fullDocs: "Lees de volledige documentatie in vereenvoudigd Chinees"
  },
  {
    code: "pt-BR",
    label: "Português (Brasil)",
    allLanguages: "Todos os idiomas",
    tagline: "Uma ferramenta desktop para Windows que baixa o histórico de dados do mercado A-share.",
    description:
      "O AShareKit usa o BaoStock para baixar dados K-line diários e intradiários. Inclui registros separados por tarefa, retomada e nova tentativa, listas de acompanhamento, datas personalizadas e exportação CSV.",
    featuresTitle: "Principais recursos",
    features: [
      "Fonte BaoStock com K-lines diários e de 5, 15, 30 e 60 minutos.",
      "Registro separado para cada tarefa, além de retomar, tentar novamente dados com falha, renomear e excluir.",
      "Listas de acompanhamento, intervalos de datas personalizados, exportação CSV UTF-8 BOM e 31 idiomas de interface."
    ],
    quickTitle: "Início rápido",
    quick: [
      "Abra Releases e baixe o ZIP portátil mais recente para Windows.",
      "Extraia o arquivo e execute AShareKit.exe. Python e Node.js não são necessários."
    ],
    disclaimer:
      "Apenas para aprendizado e pesquisa técnica. Isto não é recomendação de investimento; prevalecem as informações oficiais das bolsas e dos provedores de dados.",
    fullDocs: "Ler a documentação completa em chinês simplificado"
  },
  {
    code: "pt-PT",
    label: "Português (Portugal)",
    allLanguages: "Todos os idiomas",
    tagline: "Uma ferramenta de ambiente de trabalho Windows para transferir o histórico de dados do mercado A-share.",
    description:
      "O AShareKit utiliza o BaoStock para transferir dados K-line diários e intradiários. Inclui registos separados por tarefa, retoma e nova tentativa, listas de acompanhamento, datas personalizadas e exportação CSV.",
    featuresTitle: "Principais funcionalidades",
    features: [
      "Fonte BaoStock com K-lines diários e de 5, 15, 30 e 60 minutos.",
      "Registo separado para cada tarefa, além de retomar, tentar novamente dados falhados, renomear e eliminar.",
      "Listas de acompanhamento, intervalos de datas personalizados, exportação CSV UTF-8 BOM e 31 idiomas de interface."
    ],
    quickTitle: "Início rápido",
    quick: [
      "Abra Releases e transfira o ZIP portátil mais recente para Windows.",
      "Extraia o arquivo e execute AShareKit.exe. Python e Node.js não são necessários."
    ],
    disclaimer:
      "Apenas para aprendizagem e investigação técnica. Isto não constitui aconselhamento de investimento; prevalece a informação oficial das bolsas e dos fornecedores de dados.",
    fullDocs: "Ler a documentação completa em chinês simplificado"
  },
  {
    code: "es-419",
    label: "Español (Latinoamérica)",
    allLanguages: "Todos los idiomas",
    tagline: "Una herramienta de escritorio para Windows que descarga el historial del mercado A-share.",
    description:
      "AShareKit usa BaoStock para descargar datos K-line diarios e intradía. Incluye registros independientes por tarea, reanudación y reintentos, listas de seguimiento, fechas personalizadas y exportación CSV.",
    featuresTitle: "Funciones principales",
    features: [
      "Fuente BaoStock con K-lines diarios y de 5, 15, 30 y 60 minutos.",
      "Registros independientes para cada tarea, además de reanudar, reintentar datos fallidos, renombrar y eliminar.",
      "Listas de seguimiento, rangos de fechas personalizados, exportación CSV UTF-8 BOM y 31 idiomas de interfaz."
    ],
    quickTitle: "Inicio rápido",
    quick: [
      "Abre Releases y descarga el ZIP portátil más reciente para Windows.",
      "Extrae el archivo y ejecuta AShareKit.exe. No se requieren Python ni Node.js."
    ],
    disclaimer:
      "Solo para aprendizaje e investigación técnica. No constituye asesoramiento de inversión; prevalece la información oficial de las bolsas y los proveedores de datos.",
    fullDocs: "Leer la documentación completa en chino simplificado"
  },
  {
    code: "vi-VN",
    label: "Tiếng Việt",
    allLanguages: "Tất cả ngôn ngữ",
    tagline: "Công cụ máy tính Windows để tải dữ liệu lịch sử thị trường A-share.",
    description:
      "AShareKit sử dụng BaoStock để tải dữ liệu K-line hàng ngày và trong ngày. Công cụ có nhật ký riêng cho từng tác vụ, tiếp tục và thử lại, danh sách theo dõi, ngày tùy chỉnh và xuất CSV.",
    featuresTitle: "Tính năng chính",
    features: [
      "Nguồn dữ liệu BaoStock với K-line hàng ngày và 5, 15, 30, 60 phút.",
      "Nhật ký riêng cho mỗi tác vụ, cùng với tiếp tục, thử lại dữ liệu lỗi, đổi tên và xóa.",
      "Danh sách theo dõi, khoảng ngày tùy chỉnh, xuất CSV UTF-8 BOM và 31 ngôn ngữ giao diện."
    ],
    quickTitle: "Bắt đầu nhanh",
    quick: [
      "Mở Releases và tải tệp ZIP di động Windows mới nhất.",
      "Giải nén và chạy AShareKit.exe. Không cần Python hoặc Node.js."
    ],
    disclaimer:
      "Chỉ dành cho học tập và nghiên cứu kỹ thuật. Đây không phải lời khuyên đầu tư; thông tin chính thức từ sàn giao dịch và nhà cung cấp dữ liệu được ưu tiên.",
    fullDocs: "Đọc tài liệu đầy đủ bằng tiếng Trung giản thể"
  },
  {
    code: "ar-SA",
    label: "العربية",
    allLanguages: "جميع اللغات",
    tagline: "أداة سطح مكتب لنظام Windows لتنزيل البيانات التاريخية لسوق الأسهم الصينية A-share.",
    description:
      "يستخدم AShareKit مصدر BaoStock لتنزيل بيانات K-line اليومية وداخل اليوم. يوفر سجلات مستقلة لكل مهمة، واستئناف المهام وإعادة المحاولة، وقوائم المتابعة، والتواريخ المخصصة، وتصدير CSV.",
    featuresTitle: "الميزات الرئيسية",
    features: [
      "مصدر بيانات BaoStock مع شموع K-line اليومية وشموع 5 و15 و30 و60 دقيقة.",
      "سجل مستقل لكل مهمة، مع إمكانية الاستئناف وإعادة محاولة البيانات الفاشلة وإعادة التسمية والحذف.",
      "قوائم متابعة ونطاقات تواريخ مخصصة وتصدير CSV بترميز UTF-8 BOM وواجهة بـ31 لغة."
    ],
    quickTitle: "بدء سريع",
    quick: [
      "افتح صفحة Releases ونزّل أحدث حزمة ZIP محمولة لنظام Windows.",
      "استخرج الملفات وشغّل AShareKit.exe. لا تحتاج إلى تثبيت Python أو Node.js."
    ],
    disclaimer:
      "لأغراض التعلم والبحث التقني فقط. هذا ليس نصيحة استثمارية؛ وتكون الأولوية للمعلومات الرسمية من البورصات ومزودي البيانات.",
    fullDocs: "قراءة الوثائق الكاملة باللغة الصينية المبسطة"
  },
  {
    code: "ko-KR",
    label: "한국어",
    allLanguages: "모든 언어",
    tagline: "A주 시장의 과거 데이터를 다운로드하는 Windows 데스크톱 도구입니다.",
    description:
      "AShareKit은 BaoStock을 사용하여 일봉 및 분봉 K-line 데이터를 다운로드합니다. 작업별 독립 로그, 작업 계속 및 재시도, 관심 종목, 사용자 지정 날짜, CSV 내보내기를 제공합니다.",
    featuresTitle: "주요 기능",
    features: [
      "BaoStock 데이터 소스를 사용하며 일봉과 5분, 15분, 30분, 60분 K-line을 지원합니다.",
      "각 작업에 독립 로그를 생성하고 작업 계속, 실패 데이터 재시도, 이름 변경, 삭제를 지원합니다.",
      "관심 종목, 사용자 지정 날짜 범위, UTF-8 BOM CSV 내보내기, 31개 인터페이스 언어를 지원합니다."
    ],
    quickTitle: "빠른 시작",
    quick: [
      "Releases를 열고 최신 Windows 포터블 ZIP을 다운로드합니다.",
      "압축을 풀고 AShareKit.exe를 실행합니다. Python과 Node.js는 필요하지 않습니다."
    ],
    disclaimer:
      "학습 및 기술 연구 목적으로만 사용하십시오. 투자 조언이 아니며 거래소와 데이터 제공업체의 공식 정보가 우선합니다.",
    fullDocs: "간체 중국어 전체 문서 읽기"
  },
  {
    code: "ms-MY",
    label: "Bahasa Melayu",
    allLanguages: "Semua bahasa",
    tagline: "Alat desktop Windows untuk memuat turun data sejarah pasaran A-share.",
    description:
      "AShareKit menggunakan BaoStock untuk memuat turun data K-line harian dan dalam hari. Ia menyediakan log tugasan berasingan, sambung dan cuba semula, senarai pantau, tarikh tersuai dan eksport CSV.",
    featuresTitle: "Ciri utama",
    features: [
      "Sumber data BaoStock dengan K-line harian serta 5, 15, 30 dan 60 minit.",
      "Log berasingan untuk setiap tugasan, termasuk sambung, cuba semula data gagal, namakan semula dan padam.",
      "Senarai pantau, julat tarikh tersuai, eksport CSV UTF-8 BOM dan 31 bahasa antara muka."
    ],
    quickTitle: "Mula pantas",
    quick: [
      "Buka Releases dan muat turun arkib ZIP mudah alih Windows terkini.",
      "Ekstrak arkib dan jalankan AShareKit.exe. Python dan Node.js tidak diperlukan."
    ],
    disclaimer:
      "Untuk pembelajaran dan penyelidikan teknikal sahaja. Ini bukan nasihat pelaburan; maklumat rasmi daripada bursa dan pembekal data diutamakan.",
    fullDocs: "Baca dokumentasi penuh dalam bahasa Cina Ringkas"
  }
];

const sourceNotes = {
  "en-US":
    "BaoStock and Sina Finance are independent data sources. BaoStock supports daily and 5, 15, 30, and 60-minute K-lines; Sina Finance currently provides daily K-lines only, with serial requests and rate-limit handling.",
  "fr-FR":
    "BaoStock et Sina Finance sont des sources de données indépendantes. BaoStock fournit des K-lines journalières et en 5, 15, 30 et 60 minutes ; Sina Finance fournit actuellement uniquement des K-lines journalières, avec des requêtes sérialisées et la gestion des limitations de débit.",
  "it-IT":
    "BaoStock e Sina Finance sono fonti dati indipendenti. BaoStock supporta K-line giornaliere e a 5, 15, 30 e 60 minuti; Sina Finance attualmente fornisce solo K-line giornaliere, con richieste seriali e gestione dei limiti di frequenza.",
  "de-DE":
    "BaoStock und Sina Finance sind unabhängige Datenquellen. BaoStock unterstützt tägliche sowie 5-, 15-, 30- und 60-Minuten-K-Linien; Sina Finance bietet derzeit nur tägliche K-Linien mit seriellen Anfragen und Behandlung von Ratenbegrenzungen.",
  "es-ES":
    "BaoStock y Sina Finance son fuentes de datos independientes. BaoStock admite velas diarias y de 5, 15, 30 y 60 minutos; Sina Finance actualmente solo ofrece velas diarias, con solicitudes en serie y gestión de límites de frecuencia.",
  "da-DK":
    "BaoStock og Sina Finance er uafhængige datakilder. BaoStock understøtter daglige K-linjer samt K-linjer på 5, 15, 30 og 60 minutter; Sina Finance leverer i øjeblikket kun daglige K-linjer med serielle anmodninger og håndtering af hastighedsgrænser.",
  "uk-UA":
    "BaoStock і Sina Finance є незалежними джерелами даних. BaoStock підтримує денні K-line та K-line за 5, 15, 30 і 60 хвилин; Sina Finance наразі надає лише денні K-line із послідовними запитами та обробкою обмежень частоти.",
  "ru-RU":
    "BaoStock и Sina Finance являются независимыми источниками данных. BaoStock поддерживает дневные K-line и K-line за 5, 15, 30 и 60 минут; Sina Finance сейчас предоставляет только дневные K-line с последовательными запросами и обработкой ограничений частоты.",
  "bg-BG":
    "BaoStock и Sina Finance са независими източници на данни. BaoStock поддържа дневни K-line и K-line за 5, 15, 30 и 60 минути; Sina Finance в момента предоставя само дневни K-line с последователни заявки и обработка на ограниченията на честотата.",
  "hu-HU":
    "A BaoStock és a Sina Finance független adatforrások. A BaoStock napi, valamint 5, 15, 30 és 60 perces K-line adatokat támogat; a Sina Finance jelenleg csak napi K-line adatokat kínál soros kérésekkel és gyakorisági korlátok kezelésével.",
  "id-ID":
    "BaoStock dan Sina Finance adalah sumber data independen. BaoStock mendukung K-line harian serta 5, 15, 30, dan 60 menit; Sina Finance saat ini hanya menyediakan K-line harian, dengan permintaan berurutan dan penanganan batas laju.",
  "tr-TR":
    "BaoStock ve Sina Finance bağımsız veri kaynaklarıdır. BaoStock günlük ve 5, 15, 30, 60 dakikalık K-line verilerini destekler; Sina Finance şu anda yalnızca günlük K-line sunar ve istekleri sırayla yürütüp hız sınırlarını yönetir.",
  "el-GR":
    "Το BaoStock και το Sina Finance είναι ανεξάρτητες πηγές δεδομένων. Το BaoStock υποστηρίζει ημερήσια K-line και K-line 5, 15, 30 και 60 λεπτών· το Sina Finance προς το παρόν παρέχει μόνο ημερήσια K-line, με σειριακά αιτήματα και διαχείριση ορίων συχνότητας.",
  "no-NO":
    "BaoStock og Sina Finance er uavhengige datakilder. BaoStock støtter daglige K-linjer og K-linjer på 5, 15, 30 og 60 minutter; Sina Finance leverer foreløpig bare daglige K-linjer, med serielle forespørsler og håndtering av frekvensgrenser.",
  "cs-CZ":
    "BaoStock a Sina Finance jsou nezávislé datové zdroje. BaoStock podporuje denní K-line a K-line za 5, 15, 30 a 60 minut; Sina Finance nyní poskytuje pouze denní K-line se sériovými požadavky a ošetřením limitů frekvence.",
  "ja-JP":
    "BaoStock と Sina Finance は独立したデータソースです。BaoStock は日足および 5、15、30、60 分足の K-line に対応し、Sina Finance は現在、日足 K-line のみを提供し、リクエストを直列化してレート制限を処理します。",
  "pl-PL":
    "BaoStock i Sina Finance to niezależne źródła danych. BaoStock obsługuje dzienne oraz 5-, 15-, 30- i 60-minutowe K-line; Sina Finance obecnie udostępnia wyłącznie dzienne K-line, wysyłając żądania sekwencyjnie i obsługując limity częstotliwości.",
  "th-TH":
    "BaoStock และ Sina Finance เป็นแหล่งข้อมูลอิสระจากกัน BaoStock รองรับ K-line รายวันและ 5, 15, 30, 60 นาที ส่วน Sina Finance ปัจจุบันให้เฉพาะ K-line รายวัน โดยส่งคำขอแบบทีละรายการและจัดการข้อจำกัดอัตราการเรียกใช้งาน",
  "sv-SE":
    "BaoStock och Sina Finance är oberoende datakällor. BaoStock stöder dagliga K-linjer samt K-linjer på 5, 15, 30 och 60 minuter; Sina Finance tillhandahåller för närvarande endast dagliga K-linjer, med seriella förfrågningar och hantering av frekvensgränser.",
  "zh-TW":
    "BaoStock 與新浪財經是彼此獨立的資料源。BaoStock 支援日線及 5、15、30、60 分鐘 K 線；新浪財經目前僅提供日線，並採用逐筆請求與限流處理。",
  "ro-RO":
    "BaoStock și Sina Finance sunt surse de date independente. BaoStock acceptă K-line zilnice și K-line de 5, 15, 30 și 60 de minute; Sina Finance oferă momentan doar K-line zilnice, cu cereri seriale și gestionarea limitelor de frecvență.",
  "fi-FI":
    "BaoStock ja Sina Finance ovat toisistaan riippumattomia tietolähteitä. BaoStock tukee päivittäisiä K-line-tietoja sekä 5, 15, 30 ja 60 minuutin K-line-tietoja; Sina Finance tarjoaa tällä hetkellä vain päivittäisiä K-line-tietoja, pyynnöt sarjassa suorittaen ja nopeusrajoitukset huomioiden.",
  "nl-NL":
    "BaoStock en Sina Finance zijn onafhankelijke databronnen. BaoStock ondersteunt dagelijkse K-lines en K-lines van 5, 15, 30 en 60 minuten; Sina Finance biedt momenteel alleen dagelijkse K-lines, met seriële verzoeken en verwerking van snelheidslimieten.",
  "pt-BR":
    "BaoStock e Sina Finance são fontes de dados independentes. O BaoStock oferece K-lines diários e de 5, 15, 30 e 60 minutos; o Sina Finance atualmente fornece apenas K-lines diários, com solicitações em série e tratamento de limites de requisição.",
  "pt-PT":
    "O BaoStock e o Sina Finance são fontes de dados independentes. O BaoStock suporta K-lines diários e de 5, 15, 30 e 60 minutos; o Sina Finance disponibiliza atualmente apenas K-lines diários, com pedidos em série e tratamento de limites de frequência.",
  "es-419":
    "BaoStock y Sina Finance son fuentes de datos independientes. BaoStock admite velas diarias y de 5, 15, 30 y 60 minutos; Sina Finance actualmente solo ofrece velas diarias, con solicitudes en serie y gestión de límites de frecuencia.",
  "vi-VN":
    "BaoStock và Sina Finance là các nguồn dữ liệu độc lập. BaoStock hỗ trợ K-line hằng ngày và 5, 15, 30, 60 phút; Sina Finance hiện chỉ cung cấp K-line hằng ngày, thực hiện yêu cầu tuần tự và xử lý giới hạn tần suất.",
  "ar-SA":
    "يُعد BaoStock وSina Finance مصدرين مستقلين للبيانات. يدعم BaoStock بيانات K-line اليومية وبيانات 5 و15 و30 و60 دقيقة؛ ويوفر Sina Finance حاليًا بيانات K-line اليومية فقط، مع تنفيذ الطلبات بالتتابع ومعالجة حدود معدل الطلب.",
  "ko-KR":
    "BaoStock과 Sina Finance는 서로 독립적인 데이터 소스입니다. BaoStock은 일봉과 5분, 15분, 30분, 60분 K-line을 지원하며, Sina Finance는 현재 일봉 K-line만 제공하고 요청을 순차 처리하며 속도 제한을 관리합니다.",
  "ms-MY":
    "BaoStock dan Sina Finance ialah sumber data yang berasingan. BaoStock menyokong K-line harian serta 5, 15, 30 dan 60 minit; Sina Finance pada masa ini hanya menyediakan K-line harian, dengan permintaan bersiri dan pengendalian had kadar."
};

const licenseNotes = {
  "en-US":
    "AShareKit is source-available and free for noncommercial learning, research, and personal use only. Commercial sale, paid distribution, or integration into commercial products requires prior written permission.",
  "fr-FR":
    "AShareKit est à code source disponible et gratuit uniquement pour un usage non commercial d’apprentissage, de recherche et personnel. Toute vente, distribution payante ou intégration dans un produit commercial exige une autorisation écrite préalable.",
  "it-IT":
    "AShareKit è a codice sorgente disponibile e gratuito solo per uso non commerciale di apprendimento, ricerca e personale. Vendita, distribuzione a pagamento o integrazione in prodotti commerciali richiedono un’autorizzazione scritta preventiva.",
  "de-DE":
    "AShareKit stellt den Quellcode bereit und ist kostenlos, jedoch nur für nichtkommerzielle Lern-, Forschungs- und persönliche Zwecke. Verkauf, kostenpflichtige Weitergabe oder die Integration in kommerzielle Produkte erfordern eine vorherige schriftliche Genehmigung.",
  "es-ES":
    "AShareKit tiene el código fuente disponible y es gratuito únicamente para aprendizaje, investigación y uso personal no comercial. La venta, distribución de pago o integración en productos comerciales requiere autorización escrita previa.",
  "da-DK":
    "AShareKit stiller kildekoden til rådighed og er gratis alene til ikke-kommerciel læring, forskning og personlig brug. Salg, betalt distribution eller integration i kommercielle produkter kræver forudgående skriftlig tilladelse.",
  "uk-UA":
    "AShareKit має відкритий доступ до вихідного коду та є безкоштовним лише для некомерційного навчання, досліджень і особистого використання. Продаж, платне розповсюдження або інтеграція в комерційні продукти потребують попереднього письмового дозволу.",
  "ru-RU":
    "AShareKit предоставляет исходный код и бесплатен только для некоммерческого обучения, исследований и личного использования. Продажа, платное распространение или интеграция в коммерческие продукты требуют предварительного письменного разрешения.",
  "bg-BG":
    "AShareKit предоставя достъп до изходния код и е безплатен само за некомерсиално обучение, изследвания и лична употреба. Продажба, платено разпространение или интеграция в комерсиални продукти изискват предварително писмено разрешение.",
  "hu-HU":
    "Az AShareKit forráskódja elérhető, és kizárólag nem kereskedelmi tanulási, kutatási és személyes használatra ingyenes. Értékesítéshez, fizetős terjesztéshez vagy kereskedelmi termékbe történő integrációhoz előzetes írásos engedély szükséges.",
  "id-ID":
    "AShareKit menyediakan kode sumber dan gratis hanya untuk pembelajaran, penelitian, dan penggunaan pribadi nonkomersial. Penjualan, distribusi berbayar, atau integrasi ke produk komersial memerlukan izin tertulis sebelumnya.",
  "tr-TR":
    "AShareKit kaynak kodu erişilebilir olarak sunulur ve yalnızca ticari olmayan öğrenme, araştırma ve kişisel kullanım için ücretsizdir. Satış, ücretli dağıtım veya ticari ürünlere entegrasyon önceden yazılı izin gerektirir.",
  "el-GR":
    "Το AShareKit διαθέτει τον πηγαίο κώδικα και είναι δωρεάν μόνο για μη εμπορική μάθηση, έρευνα και προσωπική χρήση. Η πώληση, η επί πληρωμή διανομή ή η ενσωμάτωση σε εμπορικά προϊόντα απαιτούν προηγούμενη γραπτή άδεια.",
  "no-NO":
    "AShareKit gjør kildekoden tilgjengelig og er gratis kun for ikke-kommersiell læring, forskning og personlig bruk. Salg, betalt distribusjon eller integrering i kommersielle produkter krever skriftlig tillatelse på forhånd.",
  "cs-CZ":
    "AShareKit zpřístupňuje zdrojový kód a je zdarma pouze pro nekomerční studium, výzkum a osobní použití. Prodej, placená distribuce nebo integrace do komerčních produktů vyžadují předchozí písemné svolení.",
  "ja-JP":
    "AShareKit はソースコードを公開していますが、無料利用は非商業的な学習、研究、個人利用に限られます。販売、有償配布、商用製品への統合には事前の書面による許可が必要です。",
  "pl-PL":
    "AShareKit udostępnia kod źródłowy i jest bezpłatny wyłącznie do niekomercyjnej nauki, badań i użytku osobistego. Sprzedaż, płatna dystrybucja lub integracja z produktami komercyjnymi wymagają uprzedniej pisemnej zgody.",
  "th-TH":
    "AShareKit เปิดเผยซอร์สโค้ดและให้ใช้งานฟรีเฉพาะเพื่อการเรียนรู้ การวิจัย และการใช้งานส่วนบุคคลที่ไม่ใช่เชิงพาณิชย์เท่านั้น การขาย การเผยแพร่แบบมีค่าใช้จ่าย หรือการรวมเข้ากับผลิตภัณฑ์เชิงพาณิชย์ต้องได้รับอนุญาตเป็นลายลักษณ์อักษรล่วงหน้า",
  "sv-SE":
    "AShareKit tillgängliggör källkoden och är gratis endast för icke-kommersiellt lärande, forskning och personligt bruk. Försäljning, betald distribution eller integration i kommersiella produkter kräver skriftligt tillstånd i förväg.",
  "zh-TW":
    "AShareKit 公開原始碼，但僅限非商業的學習、研究與個人使用免費使用。商業銷售、付費散布或整合至商業產品，須事先取得書面授權。",
  "ro-RO":
    "AShareKit oferă acces la codul sursă și este gratuit numai pentru învățare, cercetare și uz personal necomercial. Vânzarea, distribuirea contra cost sau integrarea în produse comerciale necesită permisiune scrisă prealabilă.",
  "fi-FI":
    "AShareKitin lähdekoodi on saatavilla, ja se on ilmainen vain ei-kaupalliseen oppimiseen, tutkimukseen ja henkilökohtaiseen käyttöön. Myynti, maksullinen jakelu tai kaupallisiin tuotteisiin integrointi edellyttää etukäteen annettua kirjallista lupaa.",
  "nl-NL":
    "AShareKit stelt de broncode beschikbaar en is alleen gratis voor niet-commercieel leren, onderzoek en persoonlijk gebruik. Verkoop, betaalde distributie of integratie in commerciële producten vereist voorafgaande schriftelijke toestemming.",
  "pt-BR":
    "O AShareKit tem código-fonte disponível e é gratuito somente para aprendizado, pesquisa e uso pessoal não comercial. Venda, distribuição paga ou integração em produtos comerciais exigem autorização escrita prévia.",
  "pt-PT":
    "O AShareKit disponibiliza o código-fonte e é gratuito apenas para aprendizagem, investigação e utilização pessoal não comercial. Venda, distribuição paga ou integração em produtos comerciais exigem autorização escrita prévia.",
  "es-419":
    "AShareKit tiene el código fuente disponible y es gratuito únicamente para aprendizaje, investigación y uso personal no comercial. La venta, distribución de pago o integración en productos comerciales requiere autorización escrita previa.",
  "vi-VN":
    "AShareKit công khai mã nguồn và miễn phí chỉ cho mục đích học tập, nghiên cứu và sử dụng cá nhân phi thương mại. Việc bán, phân phối có thu phí hoặc tích hợp vào sản phẩm thương mại phải có sự cho phép trước bằng văn bản.",
  "ar-SA":
    "يتيح AShareKit الوصول إلى الشفرة المصدرية ويُقدَّم مجانًا للتعلم والبحث والاستخدام الشخصي غير التجاري فقط. تتطلب إعادة البيع أو التوزيع المدفوع أو الدمج في منتجات تجارية إذنًا كتابيًا مسبقًا.",
  "ko-KR":
    "AShareKit은 소스 코드를 공개하고 비상업적 학습, 연구 및 개인 사용 목적으로만 무료 제공됩니다. 판매, 유료 배포 또는 상업용 제품 통합에는 사전 서면 허가가 필요합니다.",
  "ms-MY":
    "AShareKit menyediakan kod sumber dan percuma untuk pembelajaran, penyelidikan dan penggunaan peribadi bukan komersial sahaja. Penjualan, pengedaran berbayar atau penyepaduan ke dalam produk komersial memerlukan kebenaran bertulis terlebih dahulu."
};

const sectionTitles = {
  "en-US": ["Data Sources", "License and Notices"],
  "fr-FR": ["Sources de données", "Licence et mentions"],
  "it-IT": ["Fonti dei dati", "Licenza e note legali"],
  "de-DE": ["Datenquellen", "Lizenz und Hinweise"],
  "es-ES": ["Fuentes de datos", "Licencia y avisos"],
  "da-DK": ["Datakilder", "Licens og meddelelser"],
  "uk-UA": ["Джерела даних", "Ліцензія та повідомлення"],
  "ru-RU": ["Источники данных", "Лицензия и уведомления"],
  "bg-BG": ["Източници на данни", "Лиценз и уведомления"],
  "hu-HU": ["Adatforrások", "Licenc és közlemények"],
  "id-ID": ["Sumber data", "Lisensi dan pemberitahuan"],
  "tr-TR": ["Veri kaynakları", "Lisans ve bildirimler"],
  "el-GR": ["Πηγές δεδομένων", "Άδεια και σημειώσεις"],
  "no-NO": ["Datakilder", "Lisens og merknader"],
  "cs-CZ": ["Datové zdroje", "Licence a upozornění"],
  "ja-JP": ["データソース", "ライセンスと注意事項"],
  "pl-PL": ["Źródła danych", "Licencja i informacje prawne"],
  "th-TH": ["แหล่งข้อมูล", "สัญญาอนุญาตและประกาศ"],
  "sv-SE": ["Datakällor", "Licens och meddelanden"],
  "zh-TW": ["資料來源", "授權與聲明"],
  "ro-RO": ["Surse de date", "Licență și notificări"],
  "fi-FI": ["Tietolähteet", "Lisenssi ja ilmoitukset"],
  "nl-NL": ["Databronnen", "Licentie en kennisgevingen"],
  "pt-BR": ["Fontes de dados", "Licença e avisos"],
  "pt-PT": ["Fontes de dados", "Licença e avisos"],
  "es-419": ["Fuentes de datos", "Licencia y avisos"],
  "vi-VN": ["Nguồn dữ liệu", "Giấy phép và thông báo"],
  "ar-SA": ["مصادر البيانات", "الترخيص والإشعارات"],
  "ko-KR": ["데이터 소스", "라이선스 및 고지"],
  "ms-MY": ["Sumber data", "Lesen dan notis"]
};

const downloadLabels = {
  "en-US": "Download the latest release",
  "fr-FR": "Télécharger la dernière version",
  "it-IT": "Scarica l'ultima versione",
  "de-DE": "Neueste Version herunterladen",
  "es-ES": "Descargar la última versión",
  "da-DK": "Download den nyeste version",
  "uk-UA": "Завантажити останню версію",
  "ru-RU": "Скачать последнюю версию",
  "bg-BG": "Изтеглете най-новата версия",
  "hu-HU": "A legújabb verzió letöltése",
  "id-ID": "Unduh rilis terbaru",
  "tr-TR": "En son sürümü indir",
  "el-GR": "Λήψη τελευταίας έκδοσης",
  "no-NO": "Last ned nyeste versjon",
  "cs-CZ": "Stáhnout nejnovější verzi",
  "ja-JP": "最新版をダウンロード",
  "pl-PL": "Pobierz najnowszą wersję",
  "th-TH": "ดาวน์โหลดเวอร์ชันล่าสุด",
  "sv-SE": "Ladda ned senaste versionen",
  "zh-TW": "下載最新版本",
  "ro-RO": "Descarcă cea mai recentă versiune",
  "fi-FI": "Lataa uusin versio",
  "nl-NL": "Nieuwste versie downloaden",
  "pt-BR": "Baixar a versão mais recente",
  "pt-PT": "Transferir a versão mais recente",
  "es-419": "Descargar la versión más reciente",
  "vi-VN": "Tải bản phát hành mới nhất",
  "ar-SA": "تنزيل أحدث إصدار",
  "ko-KR": "최신 버전 다운로드",
  "ms-MY": "Muat turun versi terkini"
};

function languageSwitcher(locale) {
  const english = locale.code === "en-US" ? "**English**" : "[English](README.en-US.md)";
  return `[简体中文](../../README.md) | ${english} | [${locale.allLanguages}](README.md)`;
}

function renderLocale(locale) {
  const features = locale.features.map((item) => `- ${item}`).join("\n");
  const downloadLabel = downloadLabels[locale.code] ?? "Download";
  const sourceLabel = locale.code === "en-US" ? "Source code" : "GitHub";
  const sourceNote = sourceNotes[locale.code] ?? sourceNotes["en-US"];
  const licenseNote = licenseNotes[locale.code] ?? licenseNotes["en-US"];
  const [dataSourcesTitle, licenseTitle] =
    sectionTitles[locale.code] ?? sectionTitles["en-US"];

  return `# AShareKit

${languageSwitcher(locale)}

${locale.tagline}

${locale.description}

**[${downloadLabel}](${portableZip})** | **[${sourceLabel}](${repository})**

## ${locale.featuresTitle}

${features}

## ${dataSourcesTitle}

${sourceNote}

## ${licenseTitle}

${licenseNote}

[PolyForm Noncommercial License 1.0.0](../../LICENSE) · [Third-party notices](../../THIRD_PARTY_NOTICES.md)

> ${locale.disclaimer}

[${locale.fullDocs}](../../README.md)
`;
}

function renderIndex() {
  const rows = [
    "| Language | Introduction |",
    "| --- | --- |",
    "| 简体中文 | [README.md](../../README.md) |",
    ...locales.map(
      (locale) => `| ${locale.label} | [README.${locale.code}.md](README.${locale.code}.md) |`
    )
  ].join("\n");

  return `# AShareKit - Language Index

[简体中文](../../README.md) | [English](README.en-US.md)

AShareKit is available with 31 interface languages. Choose a language below to read the project introduction.

${rows}

## Data Sources

BaoStock and Sina Finance are independent data sources. BaoStock supports daily and 5, 15, 30, and 60-minute K-lines. Sina Finance currently provides daily K-lines only, with serial requests and rate-limit handling.

## License and Notices

AShareKit is source-available and free for noncommercial learning, research, and personal use only. Commercial use requires prior written permission.

[PolyForm Noncommercial License 1.0.0](../../LICENSE) · [Third-party notices](../../THIRD_PARTY_NOTICES.md)

> For learning and technical research only. This is not investment advice.
`;
}

mkdirSync(outputDir, { recursive: true });

for (const locale of locales) {
  writeFileSync(join(outputDir, `README.${locale.code}.md`), renderLocale(locale), "utf8");
}

writeFileSync(join(outputDir, "README.md"), renderIndex(), "utf8");
console.log(`Generated ${locales.length} localized README files in ${outputDir}`);
