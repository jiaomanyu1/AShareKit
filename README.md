# AShareKit

A股历史数据下载工具（Windows 桌面版骨架），面向非技术用户：

- 支持数据源切换（`BaoStock`）
- 一键下载“当日最新数据”与“日期范围数据”
- 输出统一 CSV 格式（UTF-8 BOM + 固定表头）
- 提供日志导出、打开数据目录等小白友好操作
- 支持任务控制（暂停 / 继续 / 停止）和实时进度轮询

## 技术栈

- 桌面壳：Electron
- 前端：React + TypeScript + Ant Design + Tailwind
- 下载引擎：Python（providers + canonical CSV writer）

## 项目结构

```text
AShareKit/
├─ docs/
│  └─ a-share-fetcher-windows-prd.md
│  └─ windows-packaging-guide.md
├─ src/                        # React UI
│  ├─ App.tsx
│  ├─ main.tsx
│  ├─ styles/global.css
│  └─ types/electron.d.ts
├─ backend/                    # Python 下载引擎
│  ├─ cli.py
│  ├─ provider_registry.py
│  ├─ core/
│  │  ├─ models.py
│  │  └─ csv_writer.py
│  ├─ providers/
│  │  ├─ base.py
│  │  ├─ baostock_provider.py
│  │  └─ akshare_provider.py
│  └─ data/
│     ├─ daily/nofq/
│     └─ logs/
├─ electron.cjs                # Electron 主进程
├─ preload.cjs                 # 安全桥接层
├─ package.json
└─ backend/requirements.txt
```

## CSV 统一规范

输出文件：

- 路径：`backend/data/daily/nofq/`
- 文件名：`sh_600519.csv`
- 编码：UTF-8 with BOM
- 换行：CRLF

固定表头：

```csv
date,code,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg
```

## 后端依赖安装

普通用户安装 `.exe` 后**无需手动配置**：应用启动时会自动检测 Python、创建独立虚拟环境并安装 `backend/requirements.txt` 中的依赖。

开发者本地首次运行前可选手动安装：

```bash
python -m pip install -r backend/requirements.txt
```

若自动配置失败，可在应用内点击「重新检测」，或从 [python.org](https://www.python.org/downloads/) 安装 Python 3.10+（勾选 Add to PATH）。

## 前端依赖安装

> 需要先安装 Node.js 18+（当前环境若无 `npm`，请先安装 Node）

```bash
npm install
```

## 开发运行

```bash
npm run dev
```

## 打包 Windows 安装包

```bash
npm run package:win
```

详细打包说明见：`docs/windows-packaging-guide.md`

## 直接测试 Python 下载引擎

下载当日最新（限 1 只用于冒烟测试）：

```bash
python backend/cli.py --provider baostock --latest --limit 1
```

下载日期范围：

```bash
python backend/cli.py --provider baostock --start 2024-01-01 --end 2024-12-31 --limit 50
```

## 任务模式（支持暂停/继续/停止）

启动任务：

```bash
python backend/task_worker.py --task-id demo-001 --provider baostock --latest --limit 20
```

状态文件：

- `backend/data/tmp/demo-001.status.json`

控制文件：

- `backend/data/tmp/demo-001.control.json`
- 内容示例：`{"command":"pause"}` / `{"command":"run"}` / `{"command":"stop"}`
