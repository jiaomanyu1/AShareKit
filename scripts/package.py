#!/usr/bin/env python3
"""Build AShareKit Windows executable with PyInstaller.

Usage:
    py scripts/package.py

Requires:
    py -m pip install pyinstaller
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
BACKEND = ROOT / "backend"
RELEASE = ROOT / "release"
TOOLS = ROOT / ".tools"
UPX_DIR = TOOLS / "upx"
UPX_EXE = UPX_DIR / "upx.exe"


def ensure_upx():
    """Download UPX if not available."""
    if UPX_EXE.exists():
        return str(UPX_DIR)
    print(">>> 下载 UPX (可执行文件压缩工具)...")
    import urllib.request, zipfile
    UPX_DIR.mkdir(parents=True, exist_ok=True)
    url = "https://github.com/upx/upx/releases/download/v5.0.0/upx-5.0.0-win64.zip"
    zip_path = TOOLS / "upx.zip"
    try:
        urllib.request.urlretrieve(url, zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            for info in zf.infolist():
                if info.filename.endswith("upx.exe"):
                    info.filename = "upx.exe"
                    zf.extract(info, UPX_DIR)
                    break
        zip_path.unlink()
        print(f">>> UPX 已下载: {UPX_EXE}")
        return str(UPX_DIR)
    except Exception as e:
        print(f">>> UPX 下载失败 ({e})，将跳过 UPX 压缩")
        return None


def check_deps():
    try:
        import PyInstaller  # noqa: F401
    except ImportError:
        print("请先安装 PyInstaller: py -m pip install pyinstaller", file=sys.stderr)
        sys.exit(1)


def build_frontend():
    print(">>> 构建前端...")
    result = subprocess.run(["npm", "run", "build:web"], cwd=str(ROOT), shell=True)
    if result.returncode != 0:
        print("前端构建失败", file=sys.stderr)
        sys.exit(1)
    if not (DIST / "index.html").exists():
        print("dist/index.html 未找到", file=sys.stderr)
        sys.exit(1)
    print("前端构建完成")


def collect_dir(src, dest_prefix):
    """Return list of (src, dest) tuples for all files in src directory."""
    items = []
    for item in Path(src).rglob("*"):
        if item.is_dir():
            continue
        if "__pycache__" in item.parts:
            continue
        if item.suffix == ".pyc":
            continue
        rel = item.relative_to(BACKEND if BACKEND in item.parents else ROOT)
        dest = f"{dest_prefix}/{rel.parent}".replace("\\", "/").replace("src/", "")
        items.append((str(item), dest))
    return items


def build_exe():
    print(">>> 打包可执行文件...")
    RELEASE.mkdir(parents=True, exist_ok=True)
    # 清理旧的 onedir 输出
    old_dir = RELEASE / "AShareKit"
    if old_dir.exists():
        shutil.rmtree(old_dir, ignore_errors=True)

    upx_dir = ensure_upx()

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--windowed",
        "--name", "AShareKit",
        "--distpath", str(RELEASE),
    ]
    if upx_dir:
        cmd += ["--upx-dir", upx_dir]
    cmd += [
        "--add-data", f"{DIST / 'index.html'};dist",
        "--add-data", f"{DIST / 'assets'};dist/assets",
        "--add-data", f"{DIST / 'asharekit-bridge.js'};dist",
    ]

    # Add backend Python files (exclude __pycache__)
    for item in BACKEND.rglob("*"):
        if item.is_dir():
            continue
        if "__pycache__" in item.parts:
            continue
        if item.suffix == ".pyc":
            continue
        rel = item.relative_to(BACKEND)
        cmd += ["--add-data", f"{item};backend/{rel.parent}"]

    cmd += [str(BACKEND / "app.py")]

    result = subprocess.run(cmd, cwd=str(ROOT))
    if result.returncode != 0:
        print("打包失败", file=sys.stderr)
        sys.exit(1)

    app_dir = RELEASE / "AShareKit"
    exe_path = app_dir / "AShareKit.exe"
    if exe_path.exists():
        total_size = sum(f.stat().st_size for f in app_dir.rglob("*") if f.is_file())
        print(f">>> 目录打包完成: {app_dir}  ({total_size / 1024 / 1024:.1f} MB)")


def build_installer():
    """Build Inno Setup installer from onedir output."""
    app_dir = RELEASE / "AShareKit"
    if not (app_dir / "AShareKit.exe").exists():
        print(">>> 请先执行打包步骤", file=sys.stderr)
        return

    iscc = ensure_iscc()
    if not iscc:
        print(">>> Inno Setup 不可用，跳过安装包制作")
        return

    print(">>> 制作安装包...")
    result = subprocess.run([iscc, str(ROOT / "scripts" / "installer.iss")],
                           cwd=str(ROOT / "scripts"), timeout=600)
    if result.returncode != 0:
        print("安装包制作失败", file=sys.stderr)
        return

    # 找生成的安装包
    for f in RELEASE.glob("AShareKit-*-Setup.exe"):
        print(f">>> 安装包完成: {f}  ({f.stat().st_size / 1024 / 1024:.1f} MB)")
        return
    print(">>> 安装包完成 (release/ 目录)")


def clean():
    spec_file = ROOT / "AShareKit.spec"
    build_dir = ROOT / "build"
    if spec_file.exists():
        spec_file.unlink()
    if build_dir.exists():
        shutil.rmtree(build_dir, ignore_errors=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="AShareKit 打包工具")
    parser.add_argument("--installer", action="store_true", help="同时制作安装包")
    args = parser.parse_args()

    check_deps()
    build_frontend()
    build_exe()
    if args.installer:
        build_installer()
    clean()
    print(">>> 全部完成")
