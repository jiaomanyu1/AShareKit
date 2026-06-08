import type { MessageTree } from "../types";

const zhCN: MessageTree = {
  app: {
    brand: "AShareKit",
    title: "A股历史数据下载器",
    subtitle: "面向非技术用户的一键下载工具。支持多数据源，并统一导出游戏可导入的标准 CSV。"
  },
  settings: {
    title: "设置",
    language: "界面语言",
    languageZh: "简体中文",
    languageEn: "English",
    dataDir: "数据下载目录（绝对路径）",
    dataDirHint: "选择 CSV 保存的根目录；每次下载会在其下自动创建日期子文件夹。留空或使用「还原默认」则使用安装目录下的默认路径。",
    dataDirBrowse: "选择文件夹",
    dataDirReset: "还原默认",
    dataDirDefaultLabel: "默认路径",
    dataDirPickCanceled: "已取消选择",
    dataDirSaveFailed: "保存目录失败",
    autoOpenFolder: "下载完成后自动打开文件夹",
    saved: "设置已保存"
  },
  common: {
    settings: "设置",
    notSet: "未设置",
    calculating: "计算中…",
    available: "可用",
    free: "免费"
  },
  provider: {
    section: "数据源选择",
    baostock: "BaoStock",
    test: "测试连接"
  },
  date: {
    section: "下载日期",
    single: "单日",
    range: "日期范围",
    startPlaceholder: "开始日期",
    endPlaceholder: "结束日期",
    today: "今天",
    yesterday: "昨天",
    last7: "近7天",
    last1m: "近1月",
    hint: "可直接输入日期，格式 YYYY-MM-DD（如 2025-06-04）",
    currentSingle: "当前：{date}",
    currentRange: "当前：{start} 至 {end}"
  },
  barType: {
    section: "K线类型",
    daily: "日线",
    m5: "5分钟",
    m15: "15分钟",
    m30: "30分钟",
    m60: "60分钟"
  },
  scope: {
    section: "下载范围",
    group: "按分类/自选股",
    single: "单只股票",
    categorySection: "下载股票分类"
  },
  category: {
    all: "全部A股",
    mainboard: "沪深主板",
    chinext: "创业板",
    star: "科创板"
  },
  download: {
    countSection: "下载数量",
    stockCount: "本次下载股票数量：{count}",
    dataRoot: "数据目录：{path}（相对路径，每次下载自动新建子文件夹）",
    lastOutput: "本次/最近输出：{path}",
    watchlistConfig: "自选股配置",
    groupStockCount: "当前分组股票数：{count} 只",
    singleMode: "单股模式：{name}",
    start: "下载数据",
    openLastFolder: "打开本次文件夹",
    openDataRoot: "打开数据目录",
    pause: "暂停",
    resume: "继续",
    stop: "停止任务",
    todayAvailable: "✓ 所选含今天，{reason}",
    includesTodayWait: "所选含今天，当前时段暂不可下载今日数据"
  },
  task: {
    section: "任务状态",
    exportLog: "导出日志",
    currentProvider: "当前数据源：{name}",
    processed: "已处理：{done} / {total}",
    result: "成功：{ok} | 跳过：{skip} | 失败：{fail}",
    phase: "当前阶段：{phase} · 本次文件夹：{dir}",
    phaseRunning: "下载中",
    phasePaused: "已暂停",
    phaseDone: "已结束",
    folderCreating: "创建中…",
    waitingProgress: "正在等待后台返回第一条进度，请稍候…",
    noDataTitle: "以下股票无数据，未生成 CSV：",
    autoOpen: "下载完成后自动打开文件夹"
  },
  progress: {
    ready: "就绪，选择操作开始下载。",
    submitting: "正在提交下载任务…",
    taskCreated: "任务已创建，正在连接后台进程…（{n}）",
    taskStuck:
      "任务已创建，但长时间未收到进度。将自动停止并重试一次；若仍失败请检查网络或更换数据源。",
    stallNoStatus: "后台长时间无响应，正在停止并自动重试…",
    stallNoProgress: "下载进度长时间未更新，正在停止并自动重试…",
    total: "总进度 {done}/{total}（{pct}%）",
    paused: "状态：已暂停",
    summary: "结果：成功 {ok} · 跳过 {skip} · 失败 {fail}",
    noDataBrief: "无数据：{brief}{more}",
    noDataMore: " 等{count}只无数据"
  },
  message: {
    pickStock: "请先选择或输入要下载的股票",
    watchlistEmpty: "请先添加至少 1 只自选股",
    minuteOnlyBaostock: "分钟K线目前仅 BaoStock 数据源支持，请切换数据源",
    taskRunning: "已有任务在执行，请等待完成或先停止当前任务",
    taskStarted: "任务已启动",
    taskStartedOut: "任务已启动，输出：{path}",
    taskFailed: "任务失败: {error}",
    paused: "已发送暂停指令",
    resumed: "已继续任务",
    stopped: "已发送停止指令",
    logExported: "日志路径: {path}",
    downloadDoneOpen: "下载完成，已自动打开文件夹",
    noDataCsv: "有 {count} 只股票未生成 CSV（无数据）：{lines}",
    taskFailedTitle: "下载任务失败",
    downloadFailedTitle: "部分或全部下载失败",
    downloadStallRetryStarted: "已自动重新发起下载",
    downloadStallFailedTitle: "下载超时",
    downloadStallFailedBody:
      "多次尝试后仍无进展，可能是网络不稳定或当前数据源暂时不可用。请稍后再试，或切换到「{alt}」等其他数据源（当前：{provider}）。",
    downloadStallGiveUp: "下载超时已停止。请检查网络或更换数据源后重试。"
  },
  baostock: {
    scheduleTitle: "BaoStock 当日数据更新时间"
  },
  logContext: {
    singleStock: "单只股票",
    singlePrefix: "单股"
  },
  watchlist: {
    defaultName: "自选股1"
  }
};

export default zhCN;
