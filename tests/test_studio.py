import unittest

from weblog_studio.analysis import analyze, analyze_file
from weblog_studio.gui import DEMO


class TestStudio(unittest.TestCase):
    def test_demo_counts(self):
        report = analyze_file(DEMO)
        self.assertEqual((report.total, report.rejected), (9, 1))
        self.assertEqual(report.summary().requests, 8)
        self.assertEqual(report.summary("4xx").statuses[404], 1)
        self.assertEqual(report.summary("5xx").statuses[503], 1)
        self.assertEqual(report.summary().paths["/catalog"], 4)
        self.assertEqual(report.summary().hours["2025-12-07 07:00"], 3)

    def test_common_timezone_and_scrubbing(self):
        report = analyze(['192.0.2.1 - - [07/Dec/2025:01:05:00 +0300] "GET /x?secret=1 HTTP/1.0" 200 -'])
        self.assertEqual(report.summary().hours["2025-12-06 22:00"], 1)
        self.assertEqual(list(report.summary().paths), ["/x"])

    def test_invalid_calendar_and_status(self):
        report = analyze([
            'test - - [99/Dec/2025:00:00:00 +0000] "GET / HTTP/1.0" 200 -',
            'test - - [07/Dec/2025:00:00:00 +0000] "GET / HTTP/1.0" 799 -',
        ])
        self.assertEqual(report.rejected, 2)
        self.assertEqual(report.summary().requests, 0)

    def test_empty(self):
        self.assertEqual(analyze([]).summary().requests, 0)
