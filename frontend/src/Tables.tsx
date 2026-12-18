import { useEffect, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Search,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from "lucide-react";
import {
  fmt,
  api,
  pct,
  colors,
  type Dashboard,
  type Filters,
  type Page,
} from "./api";
import { Button } from "./components/ui/button";
type Row = [string, number];
type Props = {
  data: Dashboard;
  filters: Filters;
  filter: (code: string) => void;
  notify: (msg: string) => void;
};
function Path({ path, notify }: { path: string; notify: Props["notify"] }) {
  const [copied, set] = useState(false);
  return (
    <div className="path">
      <code title={path}>{path}</code>
      <button
        title="Скопировать путь"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(path);
            set(true);
            setTimeout(() => set(false), 1500);
          } catch {
            notify("Не удалось скопировать путь");
          }
        }}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}
function Share({
  n,
  total,
  color,
}: {
  n: number;
  total: number;
  color?: string;
}) {
  return (
    <div className="share">
      <div>
        <i style={{ width: (100 * n) / total + "%", background: color }} />
      </div>
      {pct(n, total)}
    </div>
  );
}
export function Tables({ data: d, filters: f, filter, notify }: Props) {
  const [page, setPage] = useState(1),
    [size, setSize] = useState(25),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "count", desc: true },
  ]);
  const [result, setResult] = useState<Page>({ rows: [], total: 0 });
  const [pending, setPending] = useState(true);
  const [order, setOrder] = useState("count");
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 180);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    let current = true;
    setPending(true);
    api()
      .get_paths(
        f,
        page,
        query,
        sorting[0].id + ":" + (sorting[0].desc ? "desc" : "asc"),
        size,
      )
      .then((r) => {
        if (current) setResult(r);
      })
      .catch(() => {
        if (current) {
          setResult({ rows: [], total: 0 });
          notify("Ошибка загрузки путей");
        }
      })
      .finally(() => {
        if (current) setPending(false);
      });
    return () => {
      current = false;
    };
  }, [page, size, query, sorting, f, notify]);
  const columns: ColumnDef<Row>[] = [
    {
      id: "path",
      header: "Путь",
      accessorFn: (r) => r[0],
      cell: ({ row }) => <Path path={row.original[0]} notify={notify} />,
    },
    {
      id: "count",
      header: "Запросы",
      accessorFn: (r) => r[1],
      cell: ({ row }) => fmt(row.original[1]),
    },
    {
      id: "share",
      header: "Доля",
      accessorFn: (r) => r[1],
      cell: ({ row }) => <Share n={row.original[1]} total={d.requests} />,
    },
  ];
  const table = useReactTable({
    data: result.rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    enableSortingRemoval: false,
    enableMultiSort: false,
    state: { sorting },
    onSortingChange: (next) => {
      setSorting(next);
      setPage(1);
    },
  });
  const codes = Object.entries(d.statuses).sort(
    ([a, x], [b, y]) =>
      (order.endsWith("-") ? -1 : 1) *
      (order.startsWith("code") ? +a - +b : y - x),
  );
  const pages = Math.max(1, Math.ceil(result.total / size));
  return (
    <div className="split lower">
      <section className="panel">
        <div className="panelhead wrap">
          <h2>Пути</h2>
          <div className="seg">
            {["", "4xx", "5xx"].map((k) => (
              <button
                key={k}
                aria-pressed={(f.code || "") === k}
                onClick={() => filter(k)}
                title="Фильтр всего экрана"
              >
                {k || "Все"}
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Поиск по пути"
              placeholder="Поиск по пути"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div
          className="scroll"
          key={page + ":" + query + ":" + size + ":" + JSON.stringify(sorting)}
        >
          <table className="paths">
            <thead>
              <tr>
                {table.getHeaderGroups()[0].headers.map((h) => {
                  const Icon =
                    h.column.getIsSorted() === "asc"
                      ? ArrowUp
                      : h.column.getIsSorted() === "desc"
                        ? ArrowDown
                        : ArrowUpDown;
                  return (
                    <th key={h.id}>
                      <button onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}{" "}
                        <Icon size={13} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr key={r.original[0]}>
                  {r.getVisibleCells().map((c) => (
                    <td key={c.id}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!result.rows.length && (
            <p className="empty">{pending ? "Загрузка…" : "Пути не найдены"}</p>
          )}
        </div>
        <div className="paging">
          Найдено {fmt(result.total)}
          <select
            value={size}
            aria-label="Строк на странице"
            onChange={(e) => {
              setPage(1);
              setSize(+e.target.value);
            }}
          >
            {[25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <Button
            size="icon"
            variant="ghost"
            title="Назад"
            disabled={page <= 1 || pending}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </Button>
          {page} / {fmt(pages)}
          <Button
            size="icon"
            variant="ghost"
            title="Далее"
            disabled={page >= pages || pending}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </section>
      <section className="panel">
        <div className="panelhead">
          <h2>Коды ответа</h2>
          <span className="subtle">{codes.length}</span>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Код", "Запросы", "Доля"].map((title, i) => {
                  const key = i ? "count" : "code";
                  return (
                    <th key={title}>
                      <button
                        onClick={() =>
                          setOrder(order === key ? key + "-" : key)
                        }
                      >
                        {title} <ArrowUpDown size={13} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {codes.map(([c, n]) => {
                const color = colors[c[0] + "xx"];
                return (
                  <tr key={c}>
                    <td>
                      <button
                        className="badge"
                        style={{ borderColor: color }}
                        onClick={() => filter(c)}
                      >
                        {c}
                      </button>
                    </td>
                    <td>{fmt(n)}</td>
                    <td>
                      <Share color={color} n={n} total={d.requests} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!codes.length && <p className="empty">Кодов нет</p>}
        </div>
      </section>
    </div>
  );
}
