#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AShareKit one-click build-and-run launcher.

Double-click AShareKit-Build.exe to:
1. Close the running AShareKit app and its old Edge/Chrome window.
2. Build the latest frontend + PyInstaller package.
3. Start the latest single-file or portable-directory build.
"""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
APP_PORT = 8560


def _configure_console():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def log(message):
    print(f"[AShareKit-Build] {message}", flush=True)


def find_root():
    env_root = os.environ.get("AShareKit_ROOT", "").strip()
    if env_root:
        candidate = Path(env_root).expanduser()
        if (candidate / "package.json").exists() and (candidate / "scripts" / "package.py").exists():
            return candidate.resolve()
    if getattr(sys, "frozen", False):
        start = Path(sys.executable).resolve().parent
    else:
        start = Path(__file__).resolve().parent.parent
    for folder in [start, *start.parents]:
        if (folder / "package.json").exists() and (folder / "scripts" / "package.py").exists():
            return folder
    return start


def _run_silent(cmd, timeout=30):
    return subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        creationflags=CREATE_NO_WINDOW,
    )


def _taskkill(image_or_pid):
    if isinstance(image_or_pid, int):
        args = ["taskkill", "/PID", str(image_or_pid), "/T", "/F"]
    else:
        args = ["taskkill", "/IM", image_or_pid, "/T", "/F"]
    result = _run_silent(args)
    return result.returncode == 0


def _close_old_windows():
    port_text = str(APP_PORT)
    ps = (
        "$targets = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | "
        "Where-Object { "
        "($_.Name -eq 'msedge.exe' -or $_.Name -eq 'chrome.exe') -and "
        "$_.CommandLine -like '*" + port_text + "*' } | "
        "Select-Object -ExpandProperty ProcessId -Unique); "
        "$count = 0; "
        "foreach ($id in $targets) { "
        "& taskkill.exe /PID $id /T /F 2>$null | Out-Null; "
        "if ($LASTEXITCODE -eq 0) { $count++ } }; "
        "$portIds = @(Get-NetTCPConnection -LocalPort " + port_text + " -State Listen "
        "-ErrorAction SilentlyContinue | "
        "Select-Object -ExpandProperty OwningProcess -Unique); "
        "foreach ($id in $portIds) { "
        "& taskkill.exe /PID $id /T /F 2>$null | Out-Null; "
        "if ($LASTEXITCODE -eq 0) { $count++ } }; "
        "$count"
    )
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
            creationflags=CREATE_NO_WINDOW,
        )
        if result.returncode != 0:
            return False
        output = result.stdout.strip()
        return output.isdigit() and int(output) > 0
    except Exception:
        return False


def close_old_app():
    log("Closing the old AShareKit instance...")
    killed = _taskkill("AShareKit.exe")
    browser_closed = _close_old_windows()
    if killed:
        log("Old AShareKit.exe closed")
    if browser_closed:
        log("Old app window closed")
    if not killed and not browser_closed:
        log("No old AShareKit process was running")


def _python_candidates():
    env_python = os.environ.get("AShareKit_PYTHON", "").strip()
    if env_python:
        yield env_python

    localappdata = os.environ.get("LOCALAPPDATA", "")
    local_python = Path(localappdata) / "Python" / "bin" / "python.exe"
    if local_python.exists():
        yield str(local_python)

    for name in ("python", "python3"):
        found = shutil.which(name)
        if found:
            yield found

    py_launcher = shutil.which("py")
    if py_launcher:
        yield py_launcher

    local_python_dir = Path(localappdata) / "Programs" / "Python"
    if local_python_dir.exists():
        for exe in sorted(local_python_dir.glob("Python*/python.exe")):
            yield str(exe)

    for base in (Path("C:/Python313"), Path("C:/Python312"), Path("C:/Python311")):
        if base.exists():
            yield str(base / "python.exe")


def _test_python(candidate):
    cmd = [candidate]
    if Path(candidate).name.lower() in ("py.exe", "py3.exe"):
        cmd.append("-3")
    cmd += ["-c", "import sys; print(sys.executable)"]
    try:
        result = _run_silent(cmd, timeout=20)
    except Exception:
        return None
    if result.returncode != 0:
        return None
    output = result.stdout.strip()
    return output.splitlines()[0] if output else None


def find_python():
    seen = set()
    for candidate in _python_candidates():
        if candidate in seen:
            continue
        seen.add(candidate)
        real = _test_python(candidate)
        if real:
            return real
    return None


def ensure_pyinstaller(python):
    result = _run_silent([python, "-m", "PyInstaller", "--version"], timeout=30)
    if result.returncode == 0:
        return True
    log("PyInstaller not detected; installing...")
    result = subprocess.run(
        [python, "-m", "pip", "install", "pyinstaller"],
        cwd=str(find_root()),
        creationflags=CREATE_NO_WINDOW,
    )
    return result.returncode == 0


def build(root, python):
    log("Building latest version (frontend + PyInstaller)...")
    result = subprocess.run([python, str(root / "scripts" / "package.py")], cwd=str(root))
    if result.returncode != 0:
        log("Build failed")
        return False
    single_exe = root / "release" / "AShareKit.exe"
    exe = single_exe if single_exe.exists() else root / "release" / "AShareKit" / "AShareKit.exe"
    if not exe.exists():
        log(f"Build output not found: {exe}")
        return False
    log(f"Build completed: {exe}")
    return True


def run_app(root):
    single_exe = root / "release" / "AShareKit.exe"
    exe = single_exe if single_exe.exists() else root / "release" / "AShareKit" / "AShareKit.exe"
    if not exe.exists():
        log(f"Packaged app not found: {exe}")
        return False
    log("Starting the latest AShareKit...")
    subprocess.Popen([str(exe)], cwd=str(exe.parent))
    return True


def wait_exit(no_pause):
    if no_pause:
        return
    try:
        input("\nPress Enter to exit...")
    except EOFError:
        pass
    except KeyboardInterrupt:
        pass


def main():
    parser = argparse.ArgumentParser(description="AShareKit one-click build-and-run")
    parser.add_argument("--run-only", action="store_true", help="start the latest build without rebuilding")
    parser.add_argument("--no-pause", action="store_true", help="do not wait for a key after finishing")
    args = parser.parse_args()

    root = find_root()
    log(f"Project directory: {root}")

    close_old_app()

    if not args.run_only:
        python = find_python()
        if not python:
            log("No usable Python interpreter found; install Python 3.10+")
            wait_exit(args.no_pause)
            return 1
        log(f"Using Python: {python}")
        if not ensure_pyinstaller(python):
            log("PyInstaller installation failed")
            wait_exit(args.no_pause)
            return 1
        if not build(root, python):
            wait_exit(args.no_pause)
            return 1

    if not run_app(root):
        wait_exit(args.no_pause)
        return 1

    log("AShareKit started")
    wait_exit(args.no_pause)
    return 0


if __name__ == "__main__":
    _configure_console()
    sys.exit(main())
