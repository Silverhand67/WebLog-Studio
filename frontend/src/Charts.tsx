import { useEffect, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { LineChart, BarChart, PieChart } from "echarts/charts";
import {
  TooltipComponent,
  GridComponent,
  DataZoomComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { ChartColumn, ChartSpline } from "lucide-react";
import { colors, fmt, groups, pct, type Dashboard, type Point } from "./api";
echarts.use([
  LineChart,
  BarChart,
  PieChart,
  TooltipComponent,
  GridComponent,
  DataZoomComponent,
  SVGRenderer,
]);
type Props = {
  data: Dashboard;
  dark: boolean;
  filter: (code: string) => void;
  select: (p: Point) => void;
};
const stamp = (s: string) =>
  s.slice(8, 10) + "." + s.slice(5, 7) + " " + s.slice(11);
function label(p: Point, unit: Dashboard["unit"]) {
  if (unit === "day") return stamp(p.start).slice(0, 5);
  if (unit === "hour" && p.start.endsWith("00:00")) return stamp(p.start);
  return p.start.slice(11);
}
export function Charts({ data: d, dark, filter, select }: Props) {
  const timeline = useRef<HTMLDivElement>(null),
    ring = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(true);
  const onSelect = useRef(select),
    onFilter = useRef(filter);
  onSelect.current = select;
  onFilter.current = filter;
  const tally = groups(d);
  const groupsShown = Object.keys(colors).filter((key) => tally[key]);
  const [hover, setHover] = useState("");
  useEffect(() => {
    setHover("");
    const line = echarts.init(timeline.current!, null, { renderer: "svg" }),
      pie = echarts.init(ring.current!, null, { renderer: "svg" });
    const axisColor = dark ? "#aab9cf" : "#64748b",
      grid = dark ? "#313e54" : "#e5eaf1";
    const counts = groups(d),
      keys = Object.keys(colors).filter((k) => counts[k]);
    const common = {
      animation: false,
      textStyle: { fontFamily: "Inter Variable, sans-serif", color: axisColor },
    };
    const missing = d.series
      .map((p, i) => (p.counts === null ? i : -1))
      .filter((i) => i >= 0);
    const zoom = d.series.length > 160;
    line.setOption({
      ...common,
      grid: {
        left: 6,
        right: 18,
        bottom: zoom ? 42 : 4,
        top: 15,
        containLabel: true,
      },
      dataZoom: zoom
        ? [{ type: "slider", bottom: 0, height: 20, showDetail: false }]
        : [],
      xAxis: {
        type: "category",
        data: d.series.map((p) => label(p, d.unit)),
        boundaryGap: bar,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: axisColor, hideOverlap: true, margin: 12 },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        axisLabel: { color: axisColor, formatter: fmt },
        splitLine: { lineStyle: { color: grid, type: "dashed" } },
      },
      tooltip: {
        trigger: "axis",
        renderMode: "richText",
        confine: true,
        transitionDuration: 0,
        formatter: (ps: { dataIndex: number }[]) => {
          let p = d.series[ps[0]?.dataIndex];
          if (!p) return "";
          return (
            stamp(p.start) +
            " – " +
            stamp(p.end) +
            " UTC\n" +
            (p.counts === null
              ? "Нет данных"
              : [
                  "Запросы   " +
                    fmt(Object.values(p.counts).reduce((a, b) => a + b, 0)),
                  ...keys.map((k) => k + "   " + fmt(p.counts?.[k] || 0)),
                ].join("\n"))
          );
        },
      },
      series: (keys.length ? keys : ["2xx"]).map((k, index) => ({
        name: k,
        markArea:
          index === 0 && missing.length
            ? {
                silent: true,
                itemStyle: { color: dark ? "#90a4c522" : "#71809618" },
                data: missing.map((i) => [
                  { xAxis: i - 0.5 },
                  { xAxis: i + 0.5 },
                ]),
              }
            : undefined,
        type: bar ? "bar" : "line",
        stack: bar ? "total" : undefined,
        data: d.series.map((p) =>
          p.counts === null ? null : p.counts[k] || 0,
        ),
        smooth: false,
        symbol: "circle",
        symbolSize: 6,
        showSymbol: d.series.length < 12,
        barMaxWidth: 34,
        itemStyle: { color: colors[k] },
        lineStyle: { width: 2.4 },
        areaStyle: bar ? undefined : { opacity: 0.16 },
        emphasis: { focus: "series" },
      })),
    });
    line.getZr().on("click", (e) => {
      const xy = [e.offsetX, e.offsetY];
      if (!line.containPixel({ gridIndex: 0 }, xy)) return;
      const i = line.convertFromPixel({ gridIndex: 0 }, xy)[0];
      const point = d.series[Math.round(i)];
      if (point?.counts) onSelect.current(point);
    });
    pie.setOption({
      ...common,
      series: [
        {
          type: "pie",
          radius: ["74%", "94%"],
          label: { show: false },
          padAngle: keys.length > 1 ? 2 : 0,
          emphasis: { scaleSize: 3 },
          data: keys.map((k) => ({
            name: k,
            value: counts[k],
            itemStyle: { color: colors[k] },
          })),
        },
      ],
    });
    pie.on("click", (p) => onFilter.current(p.name));
    pie.on("mouseover", (p) => setHover(p.name));
    pie.on("mouseout", () => setHover(""));
    const obs = new ResizeObserver(() => {
      line.resize();
      pie.resize();
    });
    obs.observe(timeline.current!);
    obs.observe(ring.current!);
    return () => {
      obs.disconnect();
      line.dispose();
      pie.dispose();
    };
  }, [d, dark, bar]);
  const legend = groupsShown.map((k) => (
    <button key={k} onClick={() => filter(k)} title={"Фильтр " + k}>
      <i style={{ background: colors[k] }} />
      {k}
      <b>{fmt(tally[k])}</b>
      <span>{pct(tally[k], d.requests)}</span>
    </button>
  ));
  return (
    <div className="split">
      <section className="panel trend">
        <div className="panelhead">
          <h2>Динамика запросов</h2>
          <span className="subtle">
            {{ minute: "По минутам", hour: "По часам", day: "По дням" }[d.unit]}{" "}
            · UTC
          </span>
          <div className="seg ml-auto">
            {[ChartSpline, ChartColumn].map((Icon, i) => (
              <button
                key={i}
                title={i ? "Столбцы" : "Линия"}
                aria-pressed={bar === !!i}
                onClick={() => setBar(!!i)}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
        </div>
        <div className="graphbox">
          <div className="plot" ref={timeline} />
          {!d.requests && (
            <div className="emptyoverlay">
              {d.series.every((p) => p.counts === null)
                ? "Нет данных за этот период"
                : "Нет запросов по фильтру"}
            </div>
          )}
        </div>
        <div className="plotfoot">
          <div className="legend">{legend}</div>
          <select
            aria-label="Перейти к интервалу"
            value=""
            onChange={(e) => select(d.series[+e.target.value])}
          >
            <option value="" disabled>
              Выбрать интервал
            </option>
            {d.series.map((p, i) => (
              <option key={i} disabled={!p.counts} value={i}>
                {stamp(p.start)} ·{" "}
                {p.counts
                  ? fmt(Object.values(p.counts).reduce((a, b) => a + b, 0))
                  : "Нет данных"}
              </option>
            ))}
          </select>
        </div>
      </section>
      <section className="panel distribution">
        <div className="panelhead">
          <h2>Статусы HTTP</h2>
        </div>
        <div className="donutwrap">
          <div className="donut">
            <div ref={ring} className="plot" />
            <div className="center">
              <b>
                {hover && tally[hover]
                  ? pct(tally[hover], d.requests)
                  : fmt(d.requests)}
              </b>
              {hover && tally[hover] ? hover : "Запросы"}
            </div>
          </div>
          <div className="legend details">
            {legend.length ? legend : <span>Нет данных в выборке</span>}
          </div>
        </div>
      </section>
    </div>
  );
}
