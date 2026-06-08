# AShareKit

A股历史数据下载工具（Windows 桌面版），面向非技术用户：

- 支持双数据源切换（**BaoStock** / **AKShare**）
- 一键下载「当日最新数据」与「日期范围数据」
- 支持股票代码列表（自选股）管理
- 支持定时调度（每日/每周/每月自动下载）
- 输出统一 CSV 格式（UTF-8 BOM + 固定表头）
- 任务控制（暂停 / 继续 / 停止）与实时进度反馈

## 技术栈

- 桌面壳：Python HTTP 服务器 + Edge/Chrome `--app` 模式
- 前端：React + TypeScript + Ant Design + Tailwind CSS
- 后端：Python（HTTP API + 下载引擎）
- 通信：`asharekit-bridge.js` 桥接层（`window.asharekit.*` → HTTP POST `/api/*`）

## 项目结构

```text
AShareKit/
├── public/
│   └── asharekit-bridge.js     # HTTP API → window.asharekit 桥接
├── src/                        # React 前端
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/             # UI 组件
│   ├── i18n/                   # 国际化 (zh-CN / en-US)
│   ├── styles/global.css
│   ├── types/asharekit.d.ts
│   └── utils/
├── backend/                    # Python 后端
│   ├── app.py                  # HTTP 服务器 (127.0.0.1:8560) + 浏览器启动
│   ├── cli.py                  # 命令行下载入口
│   ├── task_worker.py          # 后台下载任务进程
│   ├── stocks_query.py         # 股票列表查询
│   ├── provider_registry.py    # 数据源注册
│   ├── providers/
│   │   ├── base.py             # IDataProvider 接口
│   │   ├── baostock_provider.py
│   │   └── akshare_provider.py
│   ├── core/
│   │   ├── models.py           # 统一数据模型
│   │   └── csv_writer.py       # CSV 输出
│   └── requirements.txt
├── scripts/
│   └── package.py              # PyInstaller 打包脚本
├── package.json
└── vite.config.ts
```

## 运行方式

### 开发模式

```bash
# 终端 1：前端开发服务器
npm run dev:web

# 终端 2：API 服务器
py backend/app.py --dev

# 浏览器打开 http://localhost:5173
```

### 桌面应用模式

```bash
# 构建前端 + 启动桌面窗口
npm run dev:desktop

# 或单独构建前端
npm run build:web

# 启动桌面（Edge/Chrome --app 窗口）
npm run start
```

## 环境要求

- Node.js 18+ + npm
- Python 3.10+

```bash
npm install                    # 安装前端依赖
npm run setup:python           # 安装 Python 依赖
```

## 打包 Windows 单文件 exe

```bash
npm run package:win            # 自动构建前端 + PyInstaller 打包
# 输出 release/AShareKit.exe
```

## CSV 格式规范

- 路径：`backend/data/daily/nofq/`
- 文件名：`sh_600519.csv`
- 编码：UTF-8 with BOM
- 换行：CRLF
- 表头：`date,code,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg`

## 命令行测试

```bash
# 下载当日最新（1 只，冒烟测试）
python backend/cli.py --provider baostock --latest --limit 1

# 下载日期范围
python backend/cli.py --provider baostock --start 2024-01-01 --end 2024-12-31 --limit 50

# 任务模式（支持暂停/继续/停止）
python backend/task_worker.py --task-id demo-001 --provider baostock --latest --limit 20
```
