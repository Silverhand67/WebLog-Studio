"""Windows entry point for the bundled React application."""

import ctypes
import sys
import winreg
from pathlib import Path

from .service import Studio

ROOT = Path(__file__).resolve().parents[1]


def runtime_installed():
    key = (
        r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    )
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        try:
            with winreg.OpenKey(
                hive, key, 0, winreg.KEY_READ | winreg.KEY_WOW64_32KEY
            ) as reg:
                if winreg.QueryValueEx(reg, "pv")[0] not in ("", "0.0.0.0"):
                    return True
        except OSError:
            continue
    return False


def launch():
    if "--legacy" in sys.argv:
        from .gui import launch as legacy

        return legacy()

    user = ctypes.windll.user32
    user.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    if not runtime_installed():
        return user.MessageBoxW(
            None, "Установите Microsoft Edge WebView2 Runtime.", "WebLog Studio", 16
        )
    try:
        import webview
    except ImportError:
        return user.MessageBoxW(
            None, "Запустите setup.ps1 и выберите .venv в PyCharm.", "WebLog Studio", 16
        )

    entry = ROOT / "frontend" / "dist" / "index.html"
    dev = "--dev" in sys.argv and not getattr(sys, "frozen", False)
    if not entry.exists() and not dev:
        return user.MessageBoxW(
            None,
            "Соберите интерфейс командой npm.cmd --prefix frontend run build",
            "WebLog Studio",
            16,
        )
    api = Studio()
    window = webview.create_window(
        "WebLog Studio",
        "http://127.0.0.1:5173" if dev else str(entry),
        js_api=api,
        width=1280,
        height=800,
        min_size=(640, 480),
        maximized=True,
        background_color="#F6F8FB",
    )
    api._window = window

    def dropped(sender, args):
        # Trust only WebView2's native file objects, never a JS-supplied path.
        if args.get_WebMessageAsJson() == '"FilesDropped"':
            files = list(args.get_AdditionalObjects() or [])
            if len(files) == 1 and "CoreWebView2File" in str(type(files[0])):
                api._start(Path(files[0].Path))

    def ready():
        from System import Action

        def attach():
            view = window.native.webview
            view.WebMessageReceived += dropped

        window.native.Invoke(Action(attach))

    window.events.shown += ready
    icon = ROOT / "weblog_studio" / "weblog.ico"
    webview.start(
        gui="edgechromium", debug=dev, icon=str(icon) if icon.exists() else None
    )
