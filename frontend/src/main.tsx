import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  FileText,
  FolderOpen,
  HardDrive,
  LoaderCircle,
  Moon,
  Play,
  Sun,
  UploadCloud,
  X,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./style.css";
import {
  api,
  fmt,
  type Dashboard,
  type Filters,
  type Job,
  type Point,
} from "./api";
import { Button } from "./components/ui/button";
import { Metrics, Period } from "./Filters";
import { Charts } from "./Charts";
import { Tables } from "./Tables";

function Logo() {
  return (
    <div className="brand">
      <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#2563eb" />
        <path
          stroke="white"
          fill="none"
          strokeLinecap="round"
          strokeWidth="3.3"
          d="M8 16v6m6-11v16m7-19v15m6-10v5"
        />
      </svg>
      WebLog<span>Studio</span>
    </div>
  );
}
const bytes = (n: number) =>
  n < 1024
    ? n + " Б"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " КБ"
      : (n / 1048576).toFixed(1) + " МБ";
type View = { data: Dashboard; filters: Filters; file: Job };

function App() {
  const [dark, setDark] = useState(false),
    [job, setJob] = useState<Job>(),
    [view, setView] = useState<View>();
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [drag, setDrag] = useState(false);
  const [history, setHistory] = useState<Filters[]>([]);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0),
    dialog = useRef<HTMLDialogElement>(null);
  const notify = useCallback((msg: string) => setNotice(msg), []);
  const refresh = useCallback(async (f: Filters, file: Job) => {
    const seq = ++sequence.current;
    setBusy(true);
    try {
      const data = await api().get_dashboard(f);
      if (seq === sequence.current) {
        setView({ data, filters: f, file });
        setError("");
      }
    } catch {
      if (seq === sequence.current)
        setError(
          "Не удалось получить сводку. Проверьте период и повторите попытку.",
        );
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    let stopped = false,
      timer: number,
      last = "";
    api().get_theme().then(setDark);
    const poll = async () => {
      try {
        const next = await api().get_import_status();
        if (stopped) return;
        const token = next.id + next.state;
        if (last !== token || next.state === "loading") {
          setJob(next);
          if (next.state === "ready") {
            setHistory([]);
            void refresh({ id: next.id }, next);
          }
          if (next.state === "loading") setError("");
          if (next.state === "cancelled") notify("Анализ отменён");
          if (next.state === "error")
            setError(
              next.name +
                " · " +
                next.error +
                " " +
                (next.issues || [])
                  .map(([i, s]) => "Строка " + i + " — " + s)
                  .join(". "),
            );
          last = token;
        }
        timer = window.setTimeout(poll, next.state === "loading" ? 100 : 350);
      } catch {
        if (!stopped) {
          setError("Нет связи с анализатором");
          timer = window.setTimeout(poll, 1500);
        }
      }
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [notify, refresh]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 3200);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    const over = (e: DragEvent) => {
      e.preventDefault();
      setDrag(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDrag(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDrag(false);
      if (!e.isTrusted || job?.state === "loading") return;
      const files = e.dataTransfer?.files;
      if (files?.length !== 1) return notify("Перетащите один журнал");
      window.chrome.webview.postMessageWithAdditionalObjects(
        "FilesDropped",
        files,
      );
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [job?.state, notify]);
  const loading = job?.state === "loading";
  const d = view?.data,
    f = view?.filters;
  function change(next: Filters) {
    if (view) void refresh(next, view.file);
  }
  function pick(code: string) {
    if (f) change({ ...f, code });
  }
  function select(p: Point) {
    if (
      !f ||
      !d ||
      !p.counts ||
      (p.start === (f.start || d.first) && p.end === (f.end || d.last))
    )
      return;
    setHistory([...history, f]);
    change({ ...f, start: p.start, end: p.end });
  }
  function back() {
    setHistory(history.slice(0, -1));
    change({ ...history.at(-1)!, code: f?.code });
  }
  const open = (
    <Button
      variant="default"
      disabled={loading}
      onClick={() =>
        api()
          .open_file()
          .catch(() => notify("Не удалось открыть диалог"))
      }
    >
      <FolderOpen />
      Открыть файл
    </Button>
  );
  const demo = (
    <Button
      variant={view ? "ghost" : "outline"}
      disabled={loading}
      onClick={() => api().load_demo()}
    >
      <Play />
      Загрузить демо
    </Button>
  );
  const key = JSON.stringify(f);
  return (
    <div className={"app" + (dark ? " dark" : "")} aria-busy={busy}>
      <header>
        <nav>
          <Logo />
          {view && (
            <div className="file">
              <FileText size={16} />
              <span title={view.file.name}>{view.file.name}</span>
              <small>{bytes(view.file.size)}</small>
            </div>
          )}
          <div className="actions">
            <Button
              size="icon"
              variant="ghost"
              title={dark ? "Светлая тема" : "Тёмная тема"}
              onClick={() => {
                setDark(!dark);
                void api().set_theme(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            {view && (
              <>
                <Button
                  disabled={!d?.requests || loading || busy}
                  title="CSV по часам и кодам"
                  onClick={async () => {
                    try {
                      if (await api().export_csv(view.filters))
                        notify("Сводка CSV сохранена");
                    } catch {
                      notify(
                        "Не удалось сохранить CSV. Проверьте имя и доступ к файлу.",
                      );
                    }
                  }}
                >
                  <ArrowDownToLine />
                  Экспорт CSV
                </Button>
                {open}
              </>
            )}
          </div>
        </nav>
      </header>
      <main>
        {error && (
          <div className="error" role="alert">
            {error}
            <button title="Закрыть" onClick={() => setError("")}>
              <X size={17} />
            </button>
          </div>
        )}
        {loading && (
          <div className="loading panel">
            <LoaderCircle className="animate-spin" size={20} />
            <div>
              <b>{job.name}</b> · {bytes(job.size)} · Обработано строк{" "}
              {fmt(job.lines)}
              <progress value={job.progress} max={100} />
            </div>
            {job.progress}%
            <Button onClick={() => api().cancel_import()}>Отмена</Button>
          </div>
        )}
        {view && d && f ? (
          <>
            <div className="overview">
              <h1>Обзор журнала</h1>
              <div>
                Всего строк <b>{fmt(d.total)}</b>
              </div>
              <div>
                Разобрано <b>{fmt(d.parsed)}</b>
              </div>
              <button
                disabled={!d.rejected}
                onClick={() => dialog.current?.showModal()}
              >
                Пропущено <b>{fmt(d.rejected)}</b>
              </button>
            </div>
            <dialog ref={dialog}>
              <div className="panelhead">
                <h2>Пропущенные строки</h2>
                <Button
                  className="ml-auto"
                  size="icon"
                  title="Закрыть"
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </Button>
              </div>
              {Object.entries(d.reasons).map(([reason, n]) => (
                <p key={reason}>
                  {reason} — {fmt(n)}
                </p>
              ))}
              <hr />
              Первые {d.issues.length} пропусков
              {d.issues.map(([i, msg]) => (
                <p key={i}>
                  Строка {fmt(i)} · {msg}
                </p>
              ))}
            </dialog>
            <Period
              key={"period" + key}
              data={d}
              filters={f}
              filter={pick}
              change={(next) => {
                setHistory([]);
                change(next);
              }}
              back={history.length ? back : undefined}
              reset={() => {
                setHistory([]);
                change({ id: f.id });
              }}
            />
            <Metrics data={d} filters={f} filter={pick} />
            <Charts data={d} dark={dark} filter={pick} select={select} />
            <Tables
              key={"paths" + key}
              data={d}
              filters={f}
              filter={pick}
              notify={notify}
            />
            <footer>
              <CheckCircle2 size={15} />
              {busy ? "Обновляем выборку…" : "Анализ завершён"}
              {demo}
              <span className="ml-auto">Локальная обработка · UTC</span>
            </footer>
          </>
        ) : (
          !loading && (
            <div className="welcome">
              <div className="dropzone">
                <div className="upload">
                  <UploadCloud size={34} />
                </div>
                <h1>Откройте журнал доступа</h1>
                <p>
                  Перетащите сюда файл Apache или Nginx
                  <br />в формате Common или Combined
                </p>
                <div className="buttons">
                  {open}
                  {demo}
                </div>
                <svg
                  className="wave"
                  viewBox="0 0 880 105"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {Array.from({ length: 110 }, (_, i) => {
                    const h =
                      6 +
                      Math.pow(Math.cos(i * 0.029), 2) *
                        (32 +
                          22 * Math.sin(i * 0.27) +
                          19 * Math.sin(i * 1.73));
                    return (
                      <rect
                        key={i}
                        x={i * 8}
                        y={105 - h}
                        width="5"
                        height={h + 4}
                        rx="2.5"
                      />
                    );
                  })}
                </svg>
              </div>
              <span>
                <HardDrive size={16} /> Данные обрабатываются на этом компьютере
              </span>
            </div>
          )
        )}
      </main>
      {drag && <div className="drag">Отпустите файл для анализа</div>}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
function mount() {
  root.render(<App />);
}
if (window.pywebview?.api) mount();
else window.addEventListener("pywebviewready", mount, { once: true });
