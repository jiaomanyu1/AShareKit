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
    print(">>> Downloading UPX (executable compressor)...")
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
        print(f">>> UPX downloaded: {UPX_EXE}")
        return str(UPX_DIR)
    except Exception as e:
        print(f">>> UPX download failed ({e}); skipping UPX compression")
        return None


def check_deps():
    try:
        import PyInstaller  # noqa: F401
    except ImportError:
        print("Install PyInstaller first: py -m pip install pyinstaller", file=sys.stderr)
        sys.exit(1)


def build_frontend():
    print(">>> Building frontend...")
    result = subprocess.run(["npm", "run", "build:web"], cwd=str(ROOT), shell=True)
    if result.returncode != 0:
        print("Frontend build failed", file=sys.stderr)
        sys.exit(1)
    if not (DIST / "index.html").exists():
        print("dist/index.html not found", file=sys.stderr)
        sys.exit(1)
    print("Frontend build completed")


def build_exe(release_dir=RELEASE, onefile=False):
    package_type = "single-file executable" if onefile else "portable directory"
    print(f">>> Packaging {package_type}...")
    release_dir.mkdir(parents=True, exist_ok=True)
    # Clean up previous outputs so stale files cannot be mistaken for a new build.
    old_dir = release_dir / "AShareKit"
    if old_dir.exists():
        shutil.rmtree(old_dir, ignore_errors=True)
    old_exe = release_dir / "AShareKit.exe"
    if old_exe.exists():
        old_exe.unlink()

    # UPX often triggers additional antivirus warnings for public one-file builds.
    upx_dir = None if onefile else ensure_upx()

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile" if onefile else "--onedir",
        "--windowed",
        "--name", "AShareKit",
        "--distpath", str(release_dir),
    ]
    if upx_dir:
        cmd += ["--upx-dir", upx_dir]
    cmd += [
        "--add-data", f"{DIST / 'index.html'};dist",
        "--add-data", f"{DIST / 'assets'};dist/assets",
        "--add-data", f"{DIST / 'asharekit-bridge.js'};dist",
        "--add-data", f"{DIST / 'icon-512.png'};dist",
    ]

    # Add backend Python files plus the bundled stock bootstrap cache only.
    for item in BACKEND.rglob("*.py"):
        rel = item.relative_to(BACKEND)
        cmd += ["--add-data", f"{item};backend/{rel.parent}"]
    for item in (BACKEND / "data" / "bootstrap").glob("*.json"):
        cmd += ["--add-data", f"{item};backend/data/bootstrap"]

    cmd += [str(BACKEND / "app.py")]

    result = subprocess.run(cmd, cwd=str(ROOT))
    if result.returncode != 0:
        print("Packaging failed", file=sys.stderr)
        sys.exit(1)

    if onefile:
        exe_path = release_dir / "AShareKit.exe"
        if not exe_path.exists():
            print("Single-file executable was not generated", file=sys.stderr)
            sys.exit(1)
        print(
            f">>> Single-file package completed: {exe_path}  "
            f"({exe_path.stat().st_size / 1024 / 1024:.1f} MB)"
        )
    else:
        app_dir = release_dir / "AShareKit"
        exe_path = app_dir / "AShareKit.exe"
        if not exe_path.exists():
            print("Portable directory executable was not generated", file=sys.stderr)
            sys.exit(1)
        portable_readme = ROOT / "docs" / "PORTABLE_README.txt"
        if portable_readme.exists():
            shutil.copyfile(portable_readme, app_dir / "README.txt")
        total_size = sum(f.stat().st_size for f in app_dir.rglob("*") if f.is_file())
        print(f">>> Directory package completed: {app_dir}  ({total_size / 1024 / 1024:.1f} MB)")


def build_installer():
    """Build Inno Setup installer from onedir output."""
    app_dir = RELEASE / "AShareKit"
    if not (app_dir / "AShareKit.exe").exists():
        print(">>> Run the packaging step first", file=sys.stderr)
        return

    iscc = ensure_iscc()
    if not iscc:
        print(">>> Inno Setup unavailable; skipping installer build")
        return

    print(">>> Building installer...")
    result = subprocess.run([iscc, str(ROOT / "scripts" / "installer.iss")],
                           cwd=str(ROOT / "scripts"), timeout=600)
    if result.returncode != 0:
        print("Installer build failed", file=sys.stderr)
        return

    # Find the generated installer
    for f in RELEASE.glob("AShareKit-*-Setup.exe"):
        print(f">>> Installer completed: {f}  ({f.stat().st_size / 1024 / 1024:.1f} MB)")
        return
    print(">>> Installer completed (release/ directory)")


def clean():
    spec_file = ROOT / "AShareKit.spec"
    build_dir = ROOT / "build"
    if spec_file.exists():
        spec_file.unlink()
    if build_dir.exists():
        shutil.rmtree(build_dir, ignore_errors=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="AShareKit packaging tool")
    parser.add_argument("--installer", action="store_true", help="also build the installer")
    parser.add_argument(
        "--onefile",
        action="store_true",
        help="build a single-file executable instead of the default portable directory",
    )
    parser.add_argument(
        "--onedir",
        action="store_true",
        help=argparse.SUPPRESS,
    )
    parser.add_argument(
        "--output-dir",
        help="write the package to this path instead of release/",
    )
    args = parser.parse_args()
    release_dir = Path(args.output_dir).resolve() if args.output_dir else RELEASE
    if args.installer and release_dir != RELEASE:
        parser.error("--installer cannot be combined with --output-dir")
    if args.installer and args.onefile:
        parser.error("--installer cannot be combined with --onefile")

    check_deps()
    build_frontend()
    build_exe(release_dir, onefile=args.onefile)
    if args.installer:
        build_installer()
    clean()
    print(">>> All done")
