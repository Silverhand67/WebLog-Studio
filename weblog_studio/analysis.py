"""Streaming adaptation of the WebLog coursework parser."""

import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path

DEMO = Path(__file__).with_name("demo.logdata")
LINE = re.compile(
    r'(\S+) \S+ \S+ \[([^]]+)\] "([^"]*)" (\d{3}) (\d+|-)'
    r'(?: "(?:\\.|[^"\\])*" "(?:\\.|[^"\\])*")?'
)
MONTHS = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
]


@dataclass
class Bucket:
    hours: Counter = field(default_factory=Counter)
    paths: Counter = field(default_factory=Counter)
    statuses: Counter = field(default_factory=Counter)
    requests: int = 0


@dataclass
class Report:
    # Each path is held once per (minute UTC, status), not once per request.
    minutes: dict = field(
        default_factory=lambda: defaultdict(lambda: defaultdict(Counter))
    )
    total: int = 0
    rejected: int = 0
    issues: list = field(default_factory=list)
    reasons: Counter = field(default_factory=Counter)
    codes: set = field(default_factory=set)

    def reject(self, reason):
        self.rejected += 1
        self.reasons[reason] += 1
        if len(self.issues) < 100:
            self.issues.append((self.total, reason))

    def summary(self, group="Все"):
        """Compatibility with the original Tkinter dashboard."""
        result = Bucket()
        for minute, codes in self.minutes.items():
            for code, paths in codes.items():
                if group in ("Все", f"{code // 100}xx"):
                    n = paths.total()
                    result.requests += n
                    result.paths.update(paths)
                    result.statuses[code] += n
                    result.hours[minute[:13].replace("T", " ") + ":00"] += n
        return result


class Cancelled(Exception):
    pass


@lru_cache(maxsize=4096)
def utc_minute(stamp):
    month = MONTHS.index(stamp[3:6].lower()) + 1
    dt = datetime.strptime(stamp[:3] + str(month) + stamp[6:], "%d/%m/%Y:%H:%M:%S %z")
    return dt.astimezone(UTC).isoformat(timespec="minutes")[:16]


def analyze(lines):
    report = Report()
    for line in lines:
        report.total += 1
        match = LINE.fullmatch(line.rstrip("\r\n"))
        if not match or match[1] == "-":
            report.reject("Не соответствует Common или Combined")
            continue
        _, stamp, request, status_text, _ = match.groups()
        status = int(status_text)
        parts = request.split()
        if len(parts) != 3 or not parts[2].startswith("HTTP/"):
            report.reject("Некорректная строка запроса")
            continue
        if not 100 <= status <= 599:
            report.reject("Некорректный код HTTP")
            continue
        try:
            minute = utc_minute(stamp)
        except (ValueError, OverflowError):
            report.reject("Некорректная дата или часовой пояс")
            continue
        path = parts[1].split("?", 1)[0].split("#", 1)[0]
        if path.startswith(("http://", "https://")):
            path = "/" + path.partition("://")[2].partition("/")[2]
        report.minutes[minute][status][path] += 1
        report.codes.add(status)
    return report


def analyze_file(path, *, cancel=None, progress=None):
    def lines(stream):
        offset = 0
        index = -1
        for index, raw in enumerate(stream):
            if cancel is not None and cancel.is_set():
                raise Cancelled
            if index % 512 == 0 and progress:
                progress(offset, index)
            offset += len(raw)
            yield raw.decode("utf-8" if index else "utf-8-sig", errors="replace")
        if progress:
            progress(offset, index + 1)

    with open(path, "rb") as stream:
        return analyze(lines(stream))
