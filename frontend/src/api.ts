export type Filters = {
  id: number;
  start?: string;
  end?: string;
  code?: string;
};
export type Counts = Record<string, number>;
export type Point = { start: string; end: string; counts: Counts | null };
export type Issues = [number, string][];
export type Dashboard = {
  total: number;
  parsed: number;
  rejected: number;
  issues: Issues;
  reasons: Counts;
  first: string;
  last: string;
  codes: number[];
  requests: number;
  statuses: Counts;
  unit: "day" | "hour" | "minute";
  series: Point[];
};
export type Job = {
  id: number;
  name: string;
  size: number;
  state: "idle" | "loading" | "ready" | "cancelled" | "error";
  progress: number;
  lines: number;
  error?: string;
  issues?: Issues;
};
export type Page = { total: number; rows: [string, number][] };
interface Api {
  open_file(): Promise<void>;
  load_demo(): Promise<void>;
  get_import_status(): Promise<Job>;
  cancel_import(): Promise<void>;
  get_dashboard(f: Filters): Promise<Dashboard>;
  get_paths(
    f: Filters,
    page: number,
    search: string,
    sort: string,
    size: number,
  ): Promise<Page>;
  export_csv(f: Filters): Promise<boolean>;
  get_theme(): Promise<boolean>;
  set_theme(dark: boolean): Promise<void>;
}
declare global {
  interface Window {
    pywebview: { api: Api };
    chrome: {
      webview: {
        postMessageWithAdditionalObjects: (
          msg: string,
          files: FileList,
        ) => void;
      };
    };
  }
}
export const api = () => window.pywebview.api;
export const fmt = (n: number) => n.toLocaleString("ru-RU");
export const pct = (n: number, total: number) =>
  (total ? (100 * n) / total : 0).toLocaleString("ru-RU", {
    maximumFractionDigits: 2,
  }) + "%";
export const colors: Record<string, string> = {
  "1xx": "#9272dc",
  "2xx": "#10b981",
  "3xx": "#38a4ee",
  "4xx": "#f59e23",
  "5xx": "#ef505b",
};
export function groups(d: Dashboard) {
  const g: Counts = {};
  for (const [code, n] of Object.entries(d.statuses)) {
    const key = code[0] + "xx";
    g[key] = (g[key] || 0) + n;
  }
  return g;
}
