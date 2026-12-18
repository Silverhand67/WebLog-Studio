"""Bridge methods exposed to the bundled page. File paths stay in Python."""

import os
from pathlib import Path
from threading import Event, Lock, Thread

from .analysis import DEMO, Cancelled, analyze_file
from .dashboard import Selection


class Studio:
    def __init__(self):
        self._window = None
        self._lock = Lock()
        self._stop = Event()
        self._job = {"state": "idle", "id": 0}
        self._report = None
        self._revision = 0
        self._cached = None
        self._source = None
        self._theme = (
            Path(os.getenv("LOCALAPPDATA", Path.home())) / "WebLog Studio" / "theme.txt"
        )

    def get_theme(self):
        try:
            return self._theme.read_text() == "dark"
        except OSError:
            return False

    def set_theme(self, dark):
        self._theme.parent.mkdir(parents=True, exist_ok=True)
        self._theme.write_text("dark" if dark else "light")

    def open_file(self):
        from webview import FileDialog

        paths = self._window.create_file_dialog(
            FileDialog.OPEN,
            file_types=("Журналы (*.log;*.txt;*.logdata)", "Все файлы (*.*)"),
        )
        if paths:
            self._start(Path(paths[0]))

    def load_demo(self):
        self._start(DEMO)

    def _start(self, path):
        with self._lock:
            if self._job["state"] == "loading":
                return
            self._stop = Event()
            self._job = {
                "state": "loading",
                "name": path.name,
                "id": self._job["id"] + 1,
                "progress": 0,
                "lines": 0,
                "size": 0,
            }
        Thread(target=self._import, args=(path,), daemon=True).start()

    def _import(self, path):
        def progress(offset, lines):
            with self._lock:
                self._job.update(
                    lines=lines, progress=min(100, int(offset * 100 / max(size, 1)))
                )

        report = None
        error = ""
        try:
            size = path.stat().st_size
            with self._lock:
                self._job.update(size=size)
            report = analyze_file(path, cancel=self._stop, progress=progress)
            if not report.total:
                error = "Файл пуст"
            elif not report.minutes:
                error = "Формат не распознан. Нужен журнал Common или Combined."
        except Cancelled:
            pass
        except OSError as exc:
            error = exc.strerror or "Не удалось прочитать файл"
        except Exception:  # noqa: BLE001 - finish the worker without exposing log content
            error = "Не удалось обработать файл"
        with self._lock:
            if self._stop.is_set():
                self._job.update(state="cancelled")
            elif error:
                self._job.update(
                    state="error",
                    error=error,
                    issues=report.issues[:3] if report else [],
                )
            else:
                self._revision = self._job["id"]
                self._report = report
                self._source = path
                self._cached = None
                self._job.update(state="ready", progress=100)

    def get_import_status(self):
        with self._lock:
            return self._job.copy()

    def cancel_import(self):
        with self._lock:
            self._stop.set()

    def _selection(self, filters):
        with self._lock:
            if not self._report or filters["id"] != self._revision:
                raise ValueError("Файл изменился. Обновите выборку.")
            if not self._cached or self._cached[0] != filters:
                self._cached = (filters.copy(), Selection(self._report, filters))
            return self._cached[1]

    def get_dashboard(self, filters):
        return self._selection(filters).dashboard()

    def get_paths(self, filters, page, search, sort, size):
        return self._selection(filters).page(page, search, sort, size)

    def export_csv(self, filters):
        from webview import FileDialog

        selection = self._selection(filters)
        result = self._window.create_file_dialog(
            FileDialog.SAVE, save_filename="weblog.csv", file_types=("CSV (*.csv)",)
        )
        if not result:
            return False
        target = Path(result if isinstance(result, str) else result[0])
        if target.suffix.lower() != ".csv":
            raise ValueError("Выберите файл с расширением .csv")
        if target.exists() and self._source.samefile(target):
            raise ValueError("Выберите другой файл для экспорта")
        selection.export(target)
        return True
