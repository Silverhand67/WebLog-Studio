"""One immutable selection drives the charts, tables and CSV."""

import csv
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta


def iso(dt):
    return dt.isoformat(timespec="minutes")


class Selection:
    def __init__(self, report, filters):
        self.report = report
        self.first = min(report.minutes)
        self.last = max(report.minutes)
        self.start = filters.get("start") or self.first
        self.end = filters.get("end") or self.last
        code = filters.get("code", "")
        if code and not re.fullmatch(r"[1-5](xx|[0-9]{2})", code):
            raise ValueError("Проверьте код HTTP")
        for value in (self.start, self.end):
            if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d", value):
                raise ValueError("Укажите дату и время UTC")
        start, end = map(datetime.fromisoformat, (self.start, self.end))
        minutes = int((end - start).total_seconds() // 60) + 1
        if minutes <= 0:
            raise ValueError("Конец периода раньше начала")
        self.unit, step = (
            ("minute", 1)
            if minutes <= 120
            else (("hour", 60) if minutes <= 4320 else ("day", 1440))
        )
        self.statuses = Counter()
        self.hours = Counter()
        self.paths = Counter()
        bins = defaultdict(Counter)
        prefix = {1: 16, 60: 13, 1440: 10}[step]
        for minute, codes in report.minutes.items():
            if self.start <= minute <= self.end:
                for status, paths in codes.items():
                    group = f"{status // 100}xx"
                    if code and code not in (str(status), group):
                        continue
                    count = paths.total()
                    self.statuses[status] += count
                    self.paths.update(paths)
                    self.hours[minute[:13], status] += count
                    bins[minute[:prefix]][group] += count

        self.series = []
        cursor = start - timedelta(minutes=(start.hour * 60 + start.minute) % step)
        # Extremely sparse files can span centuries (e.g. a typo in the year).
        # Compress long empty daily runs instead of creating millions of DOM options.
        sparse = step == 1440 and minutes > 1440 * 10000
        if sparse:
            days = iter(
                sorted(
                    {
                        key[:10]
                        for key in report.minutes
                        if self.start <= key <= self.end
                    }
                )
            )
            next_day = next(days, None)
        while cursor <= end:
            left = max(start, cursor)
            right = cursor + timedelta(minutes=step - 1)
            if sparse:
                if next_day == iso(cursor)[:10]:
                    next_day = next(days, None)
                elif next_day:
                    right = datetime.fromisoformat(next_day) - timedelta(minutes=1)
                else:
                    right = end
            lower, upper = iso(left), iso(min(end, right))
            known = upper >= self.first and lower <= self.last
            counts = bins.get(lower[:prefix], {}) if known else None
            self.series.append({"start": lower, "end": upper, "counts": counts})
            if right >= end:
                break
            cursor = right + timedelta(minutes=1)
        self.ranked = self.paths.most_common()

    def dashboard(self):
        r = self.report
        return {
            "total": r.total,
            "parsed": r.total - r.rejected,
            "rejected": r.rejected,
            "reasons": r.reasons,
            "issues": r.issues,
            "first": self.first,
            "last": self.last,
            "codes": sorted(r.codes),
            "requests": self.statuses.total(),
            "statuses": self.statuses,
            "unit": self.unit,
            "series": self.series,
        }

    def page(self, page, search="", sort="count:desc", size=25):
        if size not in (25, 50, 100) or not isinstance(page, int) or page < 1:
            raise ValueError("Проверьте номер и размер страницы")
        rows = self.ranked
        if search:
            needle = search.casefold()
            rows = [r for r in rows if needle in r[0].casefold()]
        if sort != "count:desc":
            key, direction = sort.split(":")
            rows = sorted(
                rows,
                key=lambda r: r[0].casefold() if key == "path" else r[1],
                reverse=direction == "desc",
            )
        offset = (page - 1) * size
        return {
            "total": len(rows),
            "rows": [list(r) for r in rows[offset : offset + size]],
        }

    def export(self, target):
        with open(target, "w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream, delimiter=";")
            writer.writerow(["hour_utc", "http_status", "requests"])
            for (hour, code), count in sorted(self.hours.items()):
                writer.writerow([hour.replace("T", " ") + ":00", code, count])
