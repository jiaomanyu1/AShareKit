# AShareKit

[简体中文](README.md) | [English](docs/i18n/README.en-US.md) | [全部 31 种语言](docs/i18n/README.md)

AShareKit 是一款面向 Windows 用户的 A 股历史行情下载工具。它提供桌面化界面，可批量下载日线或分钟线数据，并将结果统一导出为可被 Excel、量化工具或游戏读取的 CSV 文件。

> 本项目仅供学习和技术交流使用，不构成任何投资建议。行情数据请以交易所及数据服务商正式信息为准。

## 主要功能

- 使用 **BaoStock** 获取 A 股行情。
- 内置 BaoStock 访问规则：每日最多 50,000 次 API 请求，禁止并发连接；黑名单冻结时长按本年度累计次数 × 12 小时计算。
- 新浪财经与 BaoStock 是相互独立的数据源；新浪财经日线请求会串行执行并限制最小间隔，遇到 403/429 或访问频繁提示时停止任务。
- 支持日线、5 分钟、15 分钟、30 分钟和 60 分钟 K 线。
- 支持全部 A 股、沪深主板、创业板、科创板、自选股和单只股票下载。
- 支持单日、日期范围和“今天 / 昨天 / 近 7 天 / 近 1 月”快捷选择。
- 每次下载自动生成独立任务日志，并记录成功、跳过和失败数量。
- 历史任务按日期分组展示，可继续中止任务、补充失败数据、重命名或删除任务。
- 输出 UTF-8 BOM、CRLF 换行的 CSV，方便 Excel 直接打开。
- 提供 31 种界面语言，阿拉伯语界面支持从右到左布局。
- 内置 Steam 游戏入口：[炒股养家](https://store.steampowered.com/app/4828080/)。
- 内置 BaoStock 数据更新时间提示，避免在当日数据尚未发布时反复下载。

## 下载与使用

- [下载 Windows 便携版 ZIP](https://github.com/jiaomanyu1/AShareKit/releases/latest/download/AShareKit-v0.2.0-win64-portable.zip)
- 支持 Windows 10 和 Windows 11 64 位系统。
- 下载后请先完整解压 ZIP，再双击解压目录中的 `AShareKit.exe`。
- 不要直接在压缩包内运行；无需安装 Python 或 Node.js。

## 游戏

Steam 游戏页面：[炒股养家](https://store.steampowered.com/app/4828080/)

## 许可证

本项目源码公开并免费提供，仅限非商业的学习、研究和个人使用，适用 [PolyForm Noncommercial License 1.0.0](LICENSE)。未经版权所有者书面授权，不得将本项目或其修改版本用于商业销售、付费分发或商业产品集成。

发布包内包含第三方组件；相关版权和许可证声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 免责声明

本项目仅用于编程学习、数据处理学习和个人研究。使用者应自行确认数据许可、交易规则及使用场景的合规性。作者不对数据完整性、时效性、下载失败或任何直接、间接损失承担责任。
