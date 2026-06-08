# AShareKit 开发指南

## 项目概述
A股历史数据下载工具（Windows桌面版），支持BaoStock和AKShare数据源。

## 技术栈
- 前端：React + TypeScript + Ant Design + Tailwind CSS
- 后端：Python（HTTP 服务器 + 数据下载引擎）
- 桌面壳：Edge/Chrome --app 模式（无浏览器工具栏，看起来像桌面窗口）

## 开发环境
- Node.js 18+
- Python 3.10+
- npm 9+

## 常用命令
```bash
# 启动前端开发服务器（浏览器中调试UI）
npm run dev:web

# 构建前端 + 启动桌面应用
npm run dev:desktop

# 仅构建前端
npm run build:web

# 启动桌面应用
npm run start

# 打包Windows单文件exe（~8-12MB）
npm run package:win

# 安装Python依赖
npm run setup:python

# 测试Python后端
python backend/cli.py --provider baostock --latest --limit 1
```

## 项目结构
- `src/` - React前端代码
- `backend/` - Python后端代码
  - `app.py` - HTTP服务器 + Edge/Chrome启动器
  - `task_worker.py` - 后台下载任务进程
  - `stocks_query.py` - 股票列表查询
  - `cli.py` - 命令行下载入口
  - `providers/` - 数据源接口实现
  - `core/` - 核心数据处理
- `public/` - 静态资源
  - `asharekit-bridge.js` - HTTP API → window.asharekit 桥接
- `scripts/` - 工具脚本
  - `package.py` - PyInstaller打包脚本

## 架构说明

### 运行原理
1. `backend/app.py` 启动一个本地 HTTP 服务器（127.0.0.1:8560）
2. 通过 `subprocess.Popen` 启动 Edge/Chrome 的 `--app` 模式，加载 React 构建产物
3. `asharekit-bridge.js` 检测到浏览器环境，自动使用 `fetch('/api/*')` 调用后端
4. 后端 `JsApi` 类处理所有业务逻辑

### 前端 → 后端通信
前端通过 `window.asharekit.*` 调用后端（由 `asharekit-bridge.js` 桥接为 HTTP POST 请求）。

## 工作方式

### 开发模式
```bash
npm run dev:web          # 终端1：Vite 开发服务器
py backend/app.py --dev  # 终端2：API 服务器
# 浏览器打开 http://localhost:5173
```

### 生产模式（打包后）
```bash
# 双击 AShareKit.exe
# 自动启动 HTTP 服务器 + Edge/Chrome --app 窗口
```

## 打包
```bash
# 1. 安装 PyInstaller
py -m pip install pyinstaller

# 2. 打包（自动构建前端 + PyInstaller打包）
npm run package:win

# 输出在 release/AShareKit.exe（单文件，~8-12MB）
```

## 数据源接口
实现IDataProvider接口（backend/providers/base.py）：
- health_check(): 检查数据源可用性
- list_codes(): 获取股票代码列表
- fetch_daily(): 获取日线数据

## CSV格式规范
- 编码：UTF-8 BOM
- 换行符：CRLF
- 表头：date,code,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg

## 任务控制
- 状态文件：backend/data/tmp/{task-id}.status.json
- 控制文件：backend/data/tmp/{task-id}.control.json
- 命令：run, pause, stop

## 调试技巧
1. 前端调试：F12 打开 DevTools（--app 模式下可能需要先取消 --app 或直接打开 localhost）
2. 后端调试：查看 backend/data/logs/runtime.log
3. 任务调试：检查 status.json 和 control.json 文件
4. 直接测试 API：`curl http://127.0.0.1:8560/api/getSettings`

## 迁移自 Electron
关键变更：
- `electron.cjs` + `preload.cjs` → `backend/app.py`（HTTP服务器）
- Electron IPC → HTTP POST `/api/*`
- 前端 `window.asharekit.*` 接口不变
- `npm run package:win` 改为 PyInstaller 打包
