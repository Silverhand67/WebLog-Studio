"""Streaming adaptation of the WebLog coursework parser."""
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone

LINE = re.compile(
    r'(\S+) \S+ \S+ \[([^]]+)\] "([^"]*)" (\d{3}) (\d+|-)'
    r'(?: "(?:\\.|[^"\\])*" "(?:\\.|[^"\\])*")?'
)
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()


@dataclass
class Bucket:
    hours: Counter = field(default_factory=Counter)
    paths: Counter = field(default_factory=Counter)
    statuses: Counter = field(default_factory=Counter)
    requests: int = 0


@dataclass
class Report:
    groups: dict = field(default_factory=dict)
    total: int = 0
    rejected: int = 0

    def summary(self, group="Все"):
        if group != "Все":
            return self.groups.get(group, Bucket())
        result = Bucket()
        for item in self.groups.values():
            result.hours.update(item.hours)
            result.paths.update(item.paths)
            result.statuses.update(item.statuses)
            result.requests += item.requests
        return result


def analyze(lines):
    report = Report()
    for line in lines:
        report.total += 1
        match = LINE.fullmatch(line.rstrip("\r\n"))
        if not match:
            report.rejected += 1
            continue
        client, stamp, request, status_text, _ = match.groups()
        try:
            status = int(status_text)
            method, path, protocol = request.split()
            if client == "-" or not 100 <= status <= 599 or not protocol.startswith("HTTP/"):
                raise ValueError
            month = MONTHS.index(stamp[3:6].lower()) + 1
            timestamp = datetime.strptime(
                stamp[:3] + str(month) + stamp[6:], "%d/%m/%Y:%H:%M:%S %z"
            ).astimezone(timezone.utc)
        except (ValueError, OverflowError):
            report.rejected += 1
            continue
        # Aggregate routes without storing client identifiers, query strings or fragments.
        path = path.split("?", 1)[0].split("#", 1)[0]
        bucket = report.groups.setdefault(f"{status // 100}xx", Bucket())
        bucket.requests += 1
        bucket.hours[timestamp.strftime("%Y-%m-%d %H:00")] += 1
        bucket.paths[path] += 1
        bucket.statuses[status] += 1
    return report


def analyze_file(path):
    with open(path, encoding="utf-8-sig", errors="replace") as stream:
        return analyze(stream)
