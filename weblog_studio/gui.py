"""Native Windows-friendly interface. No server, no outgoing requests."""
from pathlib import Path
from queue import Empty, Queue
import tkinter as tk
from tkinter import filedialog, ttk
from threading import Thread

from .analysis import Report, analyze_file

DEMO = Path(__file__).with_name("demo.logdata")
BG = "#eef3f8"
INK = "#16283c"
ACCENT = "#176c80"


class Dashboard:
    def __init__(self, root):
        self.root = root
        self.report = Report()
        self.pending = Queue()
        self.result = None
        self.root.title("WebLog Studio | Анализ веб-логов")
        self.root.geometry("1020x740")
        self.root.minsize(740, 630)
        self.root.configure(bg=BG)
        outer = ttk.Frame(root, padding=18)
        outer.pack(fill="both", expand=True)
        ttk.Label(outer, text="WebLog Studio", font=("Segoe UI", 26, "bold")).pack(anchor="w")
        ttk.Label(outer, text="Локальный анализ журналов доступа Apache и Nginx").pack(anchor="w", pady=(1, 12))
        actions = ttk.Frame(outer)
        actions.pack(fill="x")
        self.open_btn = ttk.Button(actions, text="Открыть файл…", command=self.open_file)
        self.open_btn.pack(side="left")
        self.demo_btn = ttk.Button(actions, text="Загрузить демо", command=lambda: self.load(DEMO))
        self.demo_btn.pack(side="left", padx=8)
        self.group = tk.StringVar(value="Все")
        filter_ = ttk.Combobox(actions, textvariable=self.group, values=["Все", "1xx", "2xx", "3xx", "4xx", "5xx"], width=6, state="readonly")
        filter_.pack(side="right")
        filter_.bind("<<ComboboxSelected>>", self.refresh)
        ttk.Label(actions, text="Статус HTTP: ").pack(side="right")
        self.info = tk.StringVar(value="Загрузите демо или выберите свой лог.")
        ttk.Label(outer, textvariable=self.info).pack(anchor="w", pady=(8, 4))
        cards = ttk.Frame(outer, padding=(0, 6, 0, 8))
        cards.pack(fill="x")
        self.values = []
        for i, caption in enumerate(("Запросы", "HTTP 4xx", "HTTP 5xx", "Не разобрано")):
            panel = ttk.Frame(cards, padding=8, relief="groove")
            cards.columnconfigure(i, weight=1, uniform="metric")
            panel.grid(row=0, column=i, padx=(0, 5), sticky="ew")
            ttk.Label(panel, text=caption).pack(anchor="w")
            v = tk.StringVar(value="0")
            self.values.append(v)
            ttk.Label(panel, textvariable=v, font=("Segoe UI", 18, "bold")).pack(anchor="w")
        self.chart_title = tk.StringVar(value="Запросы по активным часам (UTC)")
        ttk.Label(outer, textvariable=self.chart_title, font=("Segoe UI", 12, "bold")).pack(anchor="w")
        self.chart = tk.Canvas(outer, height=184, bg="white", highlightthickness=1, highlightbackground="#d2dde7")
        self.chart.pack(fill="x", pady=(5, 12))
        self.chart.bind("<Configure>", self.draw)
        tabs = ttk.Notebook(outer)
        tabs.pack(fill="both", expand=True)
        self.urls = self.table(tabs, "Популярные пути", "Путь запроса (без параметров)")
        self.codes = self.table(tabs, "Коды ответа", "Код HTTP")
        ttk.Label(outer, text="Сводка хранится в памяти. Файлы не отправляются в сеть.", wraplength=680).pack(anchor="w", pady=(8, 0))

    def table(self, tabs, label, title):
        pane = ttk.Frame(tabs)
        tabs.add(pane, text=label)
        view = ttk.Treeview(pane, columns=("item", "count"), show="headings", height=5)
        view.heading("item", text=title, anchor="w")
        view.heading("count", text="Запросы", anchor="e")
        view.column("item", width=515, minwidth=250)
        view.column("count", width=110, stretch=False, anchor="e")
        bar = ttk.Scrollbar(pane, orient="vertical", command=view.yview)
        view.configure(yscrollcommand=bar.set)
        bar.pack(side="right", fill="y")
        view.pack(fill="both", expand=True)
        return view

    def open_file(self):
        path = filedialog.askopenfilename(filetypes=[("Журналы", "*.log *.txt"), ("Все файлы", "*.*")])
        if path:
            self.load(Path(path))

    def load(self, path):
        self.open_btn.state(["disabled"])
        self.demo_btn.state(["disabled"])
        self.info.set(f"Разбираю {path.name}…")
        def worker():
            try:
                self.pending.put((path.name, analyze_file(path), None))
            except OSError as exc:
                self.pending.put((path.name, None, exc.strerror or "не удалось прочитать файл"))
            except Exception:
                self.pending.put((path.name, None, "не удалось обработать файл"))
        Thread(target=worker, daemon=True).start()
        self.root.after(50, self.poll)

    def poll(self):
        try:
            name, report, error = self.pending.get_nowait()
        except Empty:
            self.root.after(50, self.poll)
            return
        self.open_btn.state(["!disabled"])
        self.demo_btn.state(["!disabled"])
        if error:
            self.info.set(f"{name}: {error}. Предыдущая сводка сохранена.")
            return
        self.report = report
        self.group.set("Все")
        self.refresh()
        note = ""
        if not report.total:
            note = " Файл пуст."
        elif report.total == report.rejected:
            note = " Формат не распознан."
        self.info.set(f"{name}: {report.total:,} строк, {report.rejected:,} пропущено.{note}")

    def refresh(self, event=None):
        self.result = self.report.summary(self.group.get())
        self.values[0].set(f"{self.result.requests:,}")
        for index, code in enumerate(("4xx", "5xx"), 1):
            self.values[index].set(f"{self.report.summary(code).requests:,}")
        self.values[3].set(f"{self.report.rejected:,}")
        for tree, pairs in ((self.urls, self.result.paths.most_common(30)), (self.codes, sorted(self.result.statuses.items()))):
            tree.delete(*tree.get_children())
            for key, count in pairs:
                tree.insert("", "end", values=(key, f"{count:,}"))
        self.draw()

    def draw(self, event=None):
        self.chart.delete("all")
        c = self.chart
        width, height = c.winfo_width(), c.winfo_height()
        rows = sorted(self.result.hours.items())[-24:] if self.result else []
        self.chart_title.set("Запросы: до 24 последних активных часов (UTC)")
        if not rows:
            c.create_text(width/2, height/2, text="Нет запросов для графика", fill=INK)
            return
        count_max = max(n for _, n in rows)
        x0, y0 = 38, height - 33
        c.create_line(x0, y0, width - 18, y0, fill="#94a7ba")
        c.create_text(x0 - 5, 17, text=str(count_max), anchor="e", fill=INK)
        step = (width - x0 - 20) / len(rows)
        for i, (stamp, n) in enumerate(rows):
            x = x0 + i * step + step / 2
            y = y0 - (y0 - 20) * n / count_max
            c.create_rectangle(x - step * .33, y, x + step * .33, y0, fill=ACCENT, outline="")
            if i % max(1, (len(rows)+5)//6) == 0:
                c.create_text(x, y0 + 13, text=stamp[5:13] + "ч", fill=INK, font=("Segoe UI", 8))
            if len(rows) < 10:
                c.create_text(x, max(10, y - 9), text=str(n), fill=INK, font=("Segoe UI", 9))


def launch():
    import ctypes

    ctypes.windll.shcore.SetProcessDpiAwareness(1)

    root = tk.Tk()

    style = ttk.Style(root)
    style.configure("Treeview", rowheight=32)

    Dashboard(root)
    root.mainloop()