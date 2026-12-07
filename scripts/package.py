#!/usr/bin/env python3
"""Build AShareKit Windows executable with PyInstaller.

Usage:
    py scripts/package.py

Requires:
    py -m pip install pyinstaller
"""
import os
import json
import re
import shutil
import subprocess
import sys
from importlib import metadata as importlib_metadata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
BACKEND = ROOT / "backend"
RELEASE = ROOT / "release"
TOOLS = ROOT / ".tools"
UPX_DIR = TOOLS / "upx"
UPX_EXE = UPX_DIR / "upx.exe"
ICON_ICO = ROOT / "public" / "icon.ico"
USE_UPX = os.environ.get("ASHAREKIT_USE_UPX", "").lower() in {"1", "true", "yes"}
RELEASE_DOCUMENTS = (
    ("docs/PORTABLE_README.txt", "README.txt"),
    ("LICENSE", "LICENSE"),
    ("THIRD_PARTY_NOTICES.md", "THIRD_PARTY_NOTICES.md"),
)
PYTHON_LICENSE_DISTS = {
    "altgraph",
    "baostock",
    "brotli",
    "certifi",
    "cffi",
    "charset-normalizer",
    "cryptography",
    "et-xmlfile",
    "idna",
    "lxml",
    "numpy",
    "openpyxl",
    "packaging",
    "pandas",
    "pefile",
    "pillow",
    "pyinstaller",
    "pyinstaller-hooks-contrib",
    "python-dateutil",
    "pywin32-ctypes",
    "pyyaml",
    "requests",
    "setuptools",
    "six",
    "tomli",
    "tzdata",
    "urllib3",
}
LICENSE_FILE_PREFIXES = ("LICENSE", "LICENCE", "COPYING", "NOTICE", "AUTHORS")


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


def _is_license_file(name):
    return name.upper().startswith(LICENSE_FILE_PREFIXES)


def _copy_license_file(source, target_dir):
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / source.name
    if target.exists():
        target = target_dir / f"{source.stem}-{source.suffix.lstrip('.') or 'txt'}"
    shutil.copyfile(source, target)


def collect_third_party_licenses(target_dir):
    """Collect license files for production frontend and backend dependencies."""
    target_dir.mkdir(parents=True, exist_ok=True)
    manifest = [
        "# Third-Party License Files",
        "",
        "These files are collected from the installed production dependencies.",
        "",
    ]

    lock_path = ROOT / "package-lock.json"
    if lock_path.exists():
        lock = json.loads(lock_path.read_text(encoding="utf-8"))
        for package_path, package_meta in lock.get("packages", {}).items():
            if not package_path.startswith("node_modules/") or package_meta.get("dev"):
                continue
            source_dir = ROOT / package_path
            if not source_dir.exists():
                continue
            package_name = package_meta.get("name") or package_path.rsplit("node_modules/", 1)[-1]
            version = package_meta.get("version", "unknown")
            package_target = target_dir / "node" / re.sub(
                r"[^A-Za-z0-9._-]+", "-", package_name
            )
            copied = []
            for item in source_dir.iterdir():
                if item.is_file() and _is_license_file(item.name):
                    _copy_license_file(item, package_target)
                    copied.append(item.name)
            if not copied:
                package_json = source_dir / "package.json"
                if package_json.is_file():
                    package_target.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(package_json, package_target / "package.json")
                    copied.append("package.json")
            manifest.append(
                f"- npm: {package_name} {version} ({', '.join(copied) if copied else 'license see package.json'})"
            )

    seen_python = set()
    for dist in importlib_metadata.distributions():
        raw_name = str(dist.metadata.get("Name") or "")
        normalized_name = re.sub(r"[-_.]+", "-", raw_name).lower()
        if not normalized_name or normalized_name not in PYTHON_LICENSE_DISTS:
            continue
        if normalized_name in seen_python:
            continue
        seen_python.add(normalized_name)
        version = str(dist.version or "unknown")
        package_target = target_dir / "python" / normalized_name
        copied = []
        for relative_path in dist.files or ():
            if _is_license_file(Path(relative_path).name):
                source = Path(dist.locate_file(relative_path))
                if source.is_file():
                    _copy_license_file(source, package_target)
                    copied.append(str(relative_path))
        metadata_path = getattr(dist, "_path", None)
        if metadata_path:
            source_metadata = Path(metadata_path) / "METADATA"
            if source_metadata.exists():
                package_target.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source_metadata, package_target / "METADATA")
                copied.append("METADATA")
        manifest.append(
            f"- Python: {raw_name} {version} ({', '.join(copied) if copied else 'metadata only'})"
        )

    python_license = Path(sys.base_prefix) / "LICENSE.txt"
    if python_license.exists():
        runtime_target = target_dir / "python-runtime"
        _copy_license_file(python_license, runtime_target)
        manifest.append(f"- Python runtime: {sys.version.split()[0]} (LICENSE.txt)")

    if UPX_DIR.exists():
        for item in UPX_DIR.rglob("*"):
            if item.is_file() and _is_license_file(item.name):
                _copy_license_file(item, target_dir / "upx")
                manifest.append(f"- UPX: {item.relative_to(UPX_DIR)}")

    (target_dir / "MANIFEST.txt").write_text(
        "\n".join(manifest) + "\n",
        encoding="utf-8",
    )


def copy_release_documents(target_dir):
    """Copy user-facing license and notice files beside the executable."""
    for source_name, target_name in RELEASE_DOCUMENTS:
        source = ROOT / source_name
        if source.exists():
            shutil.copyfile(source, target_dir / target_name)

    collect_third_party_licenses(target_dir / "third_party_licenses")


def prune_app_local_windows_runtime(app_dir):
    """Remove Windows UCRT files that are already part of Windows 10/11."""
    internal_dir = app_dir / "_internal"
    if not internal_dir.is_dir():
        return
    candidates = [internal_dir / "ucrtbase.dll"]
    candidates.extend(internal_dir.glob("api-ms-win-*.dll"))
    for path in candidates:
        if path.is_file():
            path.unlink()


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


def _stash_runtime_data(release_dir):
    """Move runtime data aside before PyInstaller replaces the portable app."""
    data_dir = release_dir / "AShareKit" / "data"
    if not data_dir.exists():
        return None
    backup_dir = release_dir / ".AShareKit-data-backup"
    if backup_dir.exists():
        raise RuntimeError(
            f"Previous runtime-data backup already exists: {backup_dir}"
        )
    shutil.move(str(data_dir), str(backup_dir))
    return backup_dir


def _restore_runtime_data(backup_dir, target_dir):
    if backup_dir is None or not backup_dir.exists():
        return
    target_dir.parent.mkdir(parents=True, exist_ok=True)
    if target_dir.exists():
        shutil.copytree(backup_dir, target_dir, dirs_exist_ok=True)
        shutil.rmtree(backup_dir)
    else:
        shutil.move(str(backup_dir), str(target_dir))


def build_exe(release_dir=RELEASE, onefile=False):
    package_type = "single-file executable" if onefile else "portable directory"
    print(f">>> Packaging {package_type}...")
    release_dir.mkdir(parents=True, exist_ok=True)
    data_backup = None
    try:
        data_backup = _stash_runtime_data(release_dir)
    except (OSError, RuntimeError) as exc:
        print(
            f">>> Cannot preserve existing downloads: {exc}. "
            "Close AShareKit and remove any stale .AShareKit-data-backup directory, then retry.",
            file=sys.stderr,
        )
        sys.exit(1)

    # Clean up previous outputs so stale files cannot be mistaken for a new build.
    old_dir = release_dir / "AShareKit"
    if old_dir.exists():
        shutil.rmtree(old_dir, ignore_errors=True)
    old_exe = release_dir / "AShareKit.exe"
    if old_exe.exists():
        old_exe.unlink()

    # UPX packing increases antivirus false positives for unsigned public builds.
    upx_dir = ensure_upx() if USE_UPX else None

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile" if onefile else "--onedir",
        "--windowed",
        "--hidden-import", "requests",
        "--name", "AShareKit",
        "--distpath", str(release_dir),
    ]
    if ICON_ICO.exists():
        cmd += ["--icon", str(ICON_ICO)]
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
        if "tests" in rel.parts:
            continue
        cmd += ["--add-data", f"{item};backend/{rel.parent}"]
    for item in (BACKEND / "data" / "bootstrap").glob("*.json"):
        cmd += ["--add-data", f"{item};backend/data/bootstrap"]

    cmd += [str(BACKEND / "app.py")]

    result = subprocess.run(cmd, cwd=str(ROOT))
    if result.returncode != 0:
        _restore_runtime_data(data_backup, release_dir / "AShareKit" / "data")
        print("Packaging failed", file=sys.stderr)
        sys.exit(1)

    if onefile:
        _restore_runtime_data(data_backup, release_dir / "data")
        exe_path = release_dir / "AShareKit.exe"
        if not exe_path.exists():
            print("Single-file executable was not generated", file=sys.stderr)
            sys.exit(1)
        copy_release_documents(release_dir)
        print(
            f">>> Single-file package completed: {exe_path}  "
            f"({exe_path.stat().st_size / 1024 / 1024:.1f} MB)"
        )
    else:
        app_dir = release_dir / "AShareKit"
        _restore_runtime_data(data_backup, app_dir / "data")
        exe_path = app_dir / "AShareKit.exe"
        if not exe_path.exists():
            print("Portable directory executable was not generated", file=sys.stderr)
            sys.exit(1)
        prune_app_local_windows_runtime(app_dir)
        copy_release_documents(app_dir)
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
