# AShareKit Windows 打包指南

本文档用于指导在 Windows 环境下将 AShareKit 打包成可分发安装包（`.exe`）。

## 1. 环境准备

- 操作系统：Windows 10/11
- Node.js：18+（建议安装官方 LTS，且确保 `node`、`npm` 可在终端执行）
- Python：3.10+（用于运行下载引擎）

检查命令：

```powershell
node -v
npm -v
python --version
```

## 2. 安装依赖

项目根目录执行：

```powershell
npm install
python -m pip install -r backend/requirements.txt
```

## 3. 标准打包命令（推荐）

在项目根目录执行：

```powershell
npm run package:win
```

该命令会按顺序执行：

1. `npm run build:web`（构建前端资源到 `dist/`）
2. `npm run build:electron`（编译 Electron 相关 TS）
3. `electron-builder --win nsis`（生成 Windows 安装包）

## 4. 无 `npm` 环境的替代打包方法

如果当前环境只有 `node`，没有 `npm` 命令，可在项目根目录依次执行：

```powershell
node .\node_modules\vite\bin\vite.js build
node .\node_modules\typescript\bin\tsc -p .\tsconfig.electron.json
node .\node_modules\electron-builder\cli.js --win nsis
```

说明：这三步等价于 `npm run package:win`。

## 5. 打包产物位置

默认输出目录：

- `release/`

常见文件示例：

- `AShareKit Setup <version>.exe`（安装包）
- `latest.yml`（自动更新元数据，若启用更新流程）

## 6. 常见问题

### 6.1 终端提示找不到 `npm`

原因：Node 安装不完整或环境变量未生效。  
处理：

1. 重新安装官方 Node.js（包含 npm）。
2. 关闭并重新打开终端。
3. 执行 `npm -v` 验证。

### 6.2 打包时报权限错误（缓存目录、写入目录）

处理：

- 以管理员权限运行终端；
- 或确保项目目录、用户缓存目录具备写权限。

### 6.3 Python 相关模块缺失

安装包用户：打开应用后等待顶部「正在自动配置运行环境」完成；失败时点击「重新检测」。

开发/打包机预装（可选）：

```powershell
python -m pip install -r backend/requirements.txt
```

说明：应用会在 `%APPDATA%/a-share-kit/python-venv` 创建独立虚拟环境并自动 `pip install`，避免污染用户全局 Python。

## 7. 打包前自检清单

- 能正常开发运行（`npm run dev` 或等效命令）
- 前端构建通过（`npm run build:web`）
- Electron 编译通过（`npm run build:electron`）
- Python 依赖已安装
- `release/` 目录中已生成安装包

