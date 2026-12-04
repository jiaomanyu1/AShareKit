# AShareKit

[简体中文](README.md) | [English](docs/i18n/README.en-US.md) | [全部 31 种语言](docs/i18n/README.md)

AShareKit 是一款面向 Windows 用户的 A 股历史行情下载工具。它提供桌面化界面，可批量下载日线或分钟线数据，并将结果统一导出为可被 Excel、量化工具或游戏读取的 CSV 文件。

> 本项目仅供学习和技术交流使用，不构成任何投资建议。行情数据请以交易所及数据服务商正式信息为准。

## 主要功能

- 使用 **BaoStock** 获取 A 股行情。
- 支持日线、5 分钟、15 分钟、30 分钟和 60 分钟 K 线。
- 支持全部 A 股、沪深主板、创业板、科创板、自选股和单只股票下载。
- 支持单日、日期范围和“今天 / 昨天 / 近 7 天 / 近 1 月”快捷选择。
- 每次下载自动生成独立任务日志，并记录成功、跳过和失败数量。
- 历史任务按日期分组展示，可继续中止任务、补充失败数据、重命名或删除任务。
- 输出 UTF-8 BOM、CRLF 换行的 CSV，方便 Excel 直接打开。
- 提供 31 种界面语言，阿拉伯语界面支持从右到左布局。
- 内置 Steam 游戏入口：[炒股养家](https://store.steampowered.com/app/4828080/)。
- 内置 BaoStock 数据更新时间提示，避免在当日数据尚未发布时反复下载。

## 系统要求

### 直接使用

- Windows 10 或 Windows 11，64 位。
- 项目以源码仓库为主。自行执行打包命令后，可在 `release/` 下获得 Windows 可执行程序。

### 源码开发

- Node.js 18 或更高版本
- npm 9 或更高版本
- Python 3.10 或更高版本
- Windows PowerShell

## 快速开始

```powershell
# 安装前端依赖
npm ci

# 安装 Python 数据依赖
npm run setup:python

# 构建前端并启动桌面应用
npm run dev:desktop
```

仅调试前端时，可分别启动 Vite 和后端：

```powershell
# 终端 1
npm run dev:web

# 终端 2
npm run start:dev
```

启动后访问 `http://localhost:5173`。后端 API 默认监听 `127.0.0.1:8560`。

## 构建与打包

```powershell
# 仅构建前端
npm run build:web

# 构建 Windows 单文件程序
npm run package:win

# 构建 Windows 安装包
npm run package:installer
```

构建产物位于 `release/`，运行数据、日志和下载结果默认保存在程序的 `data/` 目录中。

## 命令行

```powershell
# 下载当日最新数据，使用 1 只股票做冒烟测试
python backend/cli.py --provider baostock --latest --limit 1

# 下载指定日期范围
python backend/cli.py --provider baostock --start 2024-01-01 --end 2024-12-31 --limit 50

# 以后台任务模式运行
python backend/task_worker.py --task-id demo-001 --provider baostock --latest --limit 20
```

## 输出格式

日线 CSV 表头固定为：

```text
date,code,name,open,high,low,close,preclose,volume,amount,adjustflag,turn,tradestatus,pctChg
```

导出文件采用 UTF-8 BOM 和 CRLF 换行。BaoStock 无数据、停牌或日期不是交易日时，任务日志会记录对应股票及原始原因，方便后续补充下载。

## 任务与日志

每次新建下载任务都会生成一套独立日志，默认位于 `data/logs/`。界面中的“任务列表”会读取这些日志，并按下载日期分组展示：

- 成功、跳过、失败和总任务数量
- 数据源、K 线类型和日期范围
- 任务停止后的继续入口
- 有失败数据时的补充下载入口
- 任务重命名和删除

任务状态和控制文件保存在 `data/tmp/`。下载结果默认位于 `data/downloads/`。

## 数据源与更新说明

当前仅支持 BaoStock。日线、复权因子、分钟线和财务数据的入库时间不同；界面会显示当日数据是否已经可用。BaoStock 未返回数据的常见原因包括：

- 所选日期为周末、节假日或非交易日
- 股票当日停牌
- 数据尚未完成入库
- 股票已退市或代码不在当前可用范围内

遇到无数据结果时，请结合日志中的股票代码、日期和原始错误信息判断，不需要立即反复重试。

## 项目结构

```text
src/                 React + TypeScript 前端
backend/             Python HTTP 服务、任务进程和 BaoStock 数据适配
backend/providers/   数据源接口及 BaoStock 实现
backend/core/        数据模型与 CSV 写入
public/              前端静态资源与桌面桥接
scripts/             构建、打包和安装包脚本
docs/                项目文档和多语言介绍
```

## 国际化

界面当前提供 31 种语言，包括简体中文、繁體中文、English、日本語、한국어、Deutsch、Français、Español、Português、Русский、العربية、Tiếng Việt、Bahasa Indonesia 等。语言文件位于 `src/i18n/`，新增文案时需要同步更新翻译表并执行构建检查。项目介绍提供 31 种语言版本，可从 [多语言介绍索引](docs/i18n/README.md) 进入。

## 已知限制

- 仅提供 Windows 桌面版本。
- 当前只支持 BaoStock，数据可用性和下载速度受上游服务限制。
- “今天 / 昨天 / 近 7 天 / 近 1 月”是日期快捷入口，不会自动绕开非交易日。
- 仓库暂未附带可直接下载的正式发布包，发布包需要本地构建或从 Releases 获取。
- 项目尚未声明开源许可证。在作者补充 `LICENSE` 前，默认保留所有权利。

## 参与贡献

提交问题前，请附上 Windows 版本、操作步骤、任务日志中的关键错误以及可复现的股票代码和日期。提交代码时，请保持现有配色、任务日志格式和 CSV 契约不变，并在提交前执行：

```powershell
npx tsc --noEmit
npm run build:web
```

## 游戏与反馈

Steam 游戏页面：[炒股养家](https://store.steampowered.com/app/4828080/)

问题与建议请通过 GitHub Issues 提交：
<https://github.com/jiaomanyu1/AShareKit/issues>

## 免责声明

本项目仅用于编程学习、数据处理学习和个人研究。使用者应自行确认数据许可、交易规则及使用场景的合规性。作者不对数据完整性、时效性、下载失败或任何直接、间接损失承担责任。
