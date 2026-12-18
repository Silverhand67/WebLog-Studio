import tempfile
import unittest
from pathlib import Path
from threading import Event
from time import monotonic, sleep
from unittest.mock import patch

from weblog_studio.analysis import DEMO, Cancelled
from weblog_studio.service import Studio


class TestStudioService(unittest.TestCase):
    def wait(self):
        deadline = monotonic() + 5
        while monotonic() < deadline:
            status = self.api.get_import_status()
            if status["state"] != "loading":
                return status
            sleep(0.01)
        self.fail("Import timed out")

    def setUp(self):
        self.api = Studio()
        self.api.load_demo()
        self.filters = {"id": self.wait()["id"]}

    def test_bad_import_keeps_previous_report(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "журнал.log"
            for value in (None, "", "bad data"):
                if value is not None:
                    target.write_text(value)
                self.api._start(target)
                self.assertEqual(self.wait()["state"], "error")
                self.assertEqual(self.api.get_dashboard(self.filters)["requests"], 8)
            target.write_bytes(DEMO.read_bytes())
            self.api._start(target)
            status = self.wait()
            self.assertEqual(status["progress"], 100)
            self.assertEqual(status["lines"], 9)
            with self.assertRaises(ValueError):
                self.api.get_dashboard(self.filters)

    def test_cancel_during_read(self):
        entered = Event()

        def blocking(path, *, cancel, progress):
            progress(1, 1)
            entered.set()
            cancel.wait(3)
            raise Cancelled

        with patch("weblog_studio.service.analyze_file", blocking):
            self.api.load_demo()
            self.assertTrue(entered.wait(2))
            self.api.cancel_import()
            self.assertEqual(self.wait()["state"], "cancelled")
        self.assertEqual(self.api.get_dashboard(self.filters)["requests"], 8)

    def test_search_and_sort(self):
        paths = self.api.get_paths(self.filters, 1, "CaTa", "count:desc", 25)
        self.assertEqual(paths, {"total": 1, "rows": [["/catalog", 4]]})
        rows = self.api.get_paths(self.filters, 1, "", "path:asc", 25)["rows"]
        self.assertEqual([k for k, n in rows], sorted(k for k, n in rows))
