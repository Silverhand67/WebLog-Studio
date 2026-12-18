import { useState } from "react";
import {
  Activity,
  CheckCircle2,
  TriangleAlert,
  ServerCrash,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { fmt, groups, pct, type Dashboard, type Filters } from "./api";
import { Button } from "./components/ui/button";
type Props = {
  data: Dashboard;
  filters: Filters;
  filter: (code: string) => void;
};
export function Metrics({ data: d, filter, filters: f }: Props) {
  const totals = groups(d);
  const items = [
    ["", "Запросы", Activity, "Всего в выборке"],
    ["2xx", "Успешные", CheckCircle2, "Успешные ответы сервера"],
    ["4xx", "Ошибки клиента", TriangleAlert, "Включая коды 444 и 499"],
    ["5xx", "Ошибки сервера", ServerCrash, "Ответы с кодами 500–599"],
  ] as const;
  return (
    <div className="metrics">
      {items.map(([k, label, Icon, hint]) => {
        const n = k ? totals[k] || 0 : d.requests;
        return (
          <button
            key={k}
            className="metric panel"
            data-group={k}
            aria-pressed={!!k && f.code === k}
            title={hint + " · Нажмите для фильтрации"}
            onClick={() => filter(f.code === k ? "" : k)}
          >
            <div>
              <span className="metricicon">
                <Icon size={18} />
              </span>
              {label} {k && <strong>{k}</strong>}
            </div>
            <div>
              <b>{fmt(n)}</b>
              {k && <small>{pct(n, d.requests)}</small>}
            </div>
            <span>
              {k === "4xx"
                ? "444 · " +
                  fmt(d.statuses[444] || 0) +
                  "     499 · " +
                  fmt(d.statuses[499] || 0)
                : k
                  ? "Доля от выборки"
                  : f.code
                    ? "Статус HTTP " + f.code
                    : "Все статусы HTTP"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
export function Period({
  data: d,
  filters: f,
  filter,
  change,
  back,
  reset,
}: Props & {
  change: (next: Filters) => void;
  back?: () => void;
  reset: () => void;
}) {
  const [a, setA] = useState(f.start || d.first),
    [b, setB] = useState(f.end || d.last);
  const invalid = !a || !b || a > b;
  const dirty = a !== (f.start || d.first) || b !== (f.end || d.last);
  function quick(n: number) {
    if (!n) return change({ id: f.id, code: f.code });
    const start = new Date(Date.parse(d.last + ":00Z") - (n - 1) * 60000)
      .toISOString()
      .slice(0, 16);
    change({ ...f, start: start < d.first ? d.first : start, end: d.last });
  }
  return (
    <form
      className="filters"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) change({ ...f, start: a, end: b });
      }}
    >
      {back && (
        <Button type="button" onClick={back}>
          <ArrowLeft />К периоду
        </Button>
      )}
      <div className="range">
        <input
          aria-label="Начало UTC"
          type="datetime-local"
          value={a}
          onChange={(e) => setA(e.target.value)}
        />
        <ArrowRight size={14} />
        <input
          aria-label="Конец UTC"
          type="datetime-local"
          value={b}
          onChange={(e) => setB(e.target.value)}
        />
        <span>UTC</span>
      </div>
      {dirty && (
        <Button variant="default" disabled={invalid}>
          Применить
        </Button>
      )}
      {invalid && <span role="alert">Проверьте период</span>}
      <select
        aria-label="Быстрый период"
        value=""
        onChange={(e) => quick(+e.target.value)}
      >
        <option disabled value="">
          Период
        </option>
        <option value="0">Весь журнал</option>
        <option value="15">15 минут</option>
        <option value="60">Последний час</option>
        <option value="360">6 часов</option>
        <option value="1440">24 часа</option>
        <option value="10080">7 дней</option>
      </select>
      <select
        aria-label="Статус HTTP"
        value={f.code || ""}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">Все статусы</option>
        <optgroup label="Группы">
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n}>{n}xx</option>
          ))}
        </optgroup>
        <optgroup label="Коды HTTP">
          {d.codes.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </optgroup>
      </select>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setA(d.first);
          setB(d.last);
          reset();
        }}
      >
        <RotateCcw />
        Сбросить
      </Button>
    </form>
  );
}
