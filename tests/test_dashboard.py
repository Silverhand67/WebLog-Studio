import csv
import tempfile
import unittest
from pathlib import Path
from threading import Event

from weblog_studio.analysis import DEMO, Cancelled, analyze, analyze_file
from weblog_studio.dashboard import Selection


def row(stamp, status, path="/test"):
    return f'host - - [{stamp}] "GET {path} HTTP/1.1" {status} -'


class DashboardTests(unittest.TestCase):
    def test_demo_filter_and_export(self):
        report = analyze_file(DEMO)
        selection = Selection(report, {"code": "5xx"})
        data = selection.dashboard()
        self.assertEqual(
            (data["total"], data["parsed"], data["rejected"], data["requests"]),
            (9, 8, 1, 1),
        )
        self.assertEqual(data["statuses"], {503: 1})
        self.assertEqual(data["issues"][0][0], 9)
        self.assertEqual(selection.page(1)["rows"], [["/api/items", 1]])
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "сводка.csv"
            selection.export(target)
            self.assertTrue(target.read_bytes().startswith(b"\xef\xbb\xbf"))
            with target.open(encoding="utf-8-sig") as file:
                self.assertEqual(
                    list(csv.reader(file, delimiter=";")),
                    [
                        ["hour_utc", "http_status", "requests"],
                        ["2025-12-07 08:00", "503", "1"],
                    ],
                )

    def test_minutes_midnight_and_offsets(self):
        report = analyze(
            [
                row("08/Dec/2025:02:59:59 +0300", 444, "/a?q=1"),
                row("07/Dec/2025:23:59:00 +0000", 444, "/a"),
                row("08/Dec/2025:00:00:59 +0000", 499),
                row("08/Dec/2025:00:01:00 +0000", 404),
                row("08/Dec/2025:00:03:00 +0000", 500),
            ]
        )
        f = {"start": "2025-12-07T23:59", "end": "2025-12-08T00:00", "code": "4xx"}
        self.assertEqual(Selection(report, f).dashboard()["statuses"], {444: 2, 499: 1})
        self.assertEqual(
            Selection(report, dict(f, code="444")).page(1)["rows"], [["/a", 2]]
        )
        data = Selection(report, {}).dashboard()
        self.assertEqual(data["unit"], "minute")
        self.assertEqual(
            [sum(p["counts"].values()) for p in data["series"]], [2, 1, 1, 0, 1]
        )
        self.assertEqual(Selection(report, {"code": "503"}).dashboard()["requests"], 0)
        with self.assertRaises(ValueError):
            Selection(report, dict(f, start="2025-12-08T00:01"))

    def test_entire_period_and_edges(self):
        report = analyze(
            [
                row("06/Dec/2025:23:30:01 +0000", 200),
                row("07/Dec/2025:23:00:01 +0000", 404),
            ]
        )
        data = Selection(report, {}).dashboard()
        self.assertEqual(len(data["series"]), 25)
        self.assertEqual(data["series"][0]["start"], "2025-12-06T23:30")
        self.assertEqual(data["series"][-1]["end"], "2025-12-07T23:00")
        self.assertEqual(sum(sum(p["counts"].values()) for p in data["series"]), 2)
        outside = Selection(report, {"start": "2025-12-06T22:00"}).dashboard()
        self.assertIsNone(outside["series"][0]["counts"])

    def test_cancel_and_reject(self):
        stop = Event()
        stop.set()
        with self.assertRaises(Cancelled):
            analyze_file(DEMO, cancel=stop)
        report = analyze(["secret", row("99/Dec/2025:12:00:00 +0000", 200)])
        self.assertEqual(report.rejected, 2)
        self.assertNotIn("secret", str(report.issues))
        self.assertNotEqual(report.issues[0][1], report.issues[1][1])

    def test_long_gap_and_partial_hour_csv(self):
        report = analyze(
            [
                row("01/Jan/1970:00:00:00 +0000", 200),
                row("07/Dec/2025:22:05:00 +0000", 503),
                row("07/Dec/2025:22:06:00 +0000", 503),
            ]
        )
        whole = Selection(report, {})
        self.assertEqual(whole.unit, "day")
        self.assertEqual(sum(sum(p["counts"].values()) for p in whole.series), 3)
        subset = Selection(report, {"start": "2025-12-07T22:06"})
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "summary.csv"
            subset.export(target)
            self.assertEqual(
                target.read_text(encoding="utf-8-sig").splitlines()[1:],
                ["2025-12-07 22:00;503;1"],
            )
