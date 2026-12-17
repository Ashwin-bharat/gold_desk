"use client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  History,
  Calculator,
  Download,
  RefreshCw,
  Clock3,
  ArrowUpRight,
  ArrowDownRight,
  ArrowUp,
  ArrowDown,
  ChartNoAxesCombined,
  ChevronDown,
  CalendarDays,
  BarChart2,
} from "lucide-react";
import { Button } from "../components/ui/button";
import {
  analyzeGoldSilverRatio,
  analyzeIntraday,
  analyzePeriod,
  buildInsights,
} from "../lib/analysis";
import {
  change,
  day,
  hasRangeData,
  Quote,
  ranges,
  windowed,
} from "../lib/prices";
import { Chart, Spark, Bars, money, colors } from "./chart";
const names = ["Gold", "Silver", "Compare"];
const summaryWindows = [
  { key: "1D", title: "1 Day" },
  { key: "1W", title: "1 Week" },
  { key: "1M", title: "1 Month" },
  { key: "3M", title: "3 Months" },
] as const;
const date = (q: Quote) =>
  new Date(q.at).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
const dateFromIso = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  });
function RangeBar({
  pct,
  color,
}: {
  pct: number;
  color: string;
}) {
  return (
    <div className="mt-2">
      <div className="relative h-1.5 w-full rounded-full bg-[#eef0f3]">
        <div
          className="h-full rounded-full opacity-30"
          style={{ width: `${pct}%`, background: color }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm"
          style={{ left: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}
function Gain({ a, b }: { a: number; b: number }) {
  const { delta, pct } = change(a, b);
  return (
    <span className={"gain " + (delta < 0 ? "loss" : "")}>
      {delta < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
      {delta < 0 ? "−" : "+"}
      {money(Math.abs(delta))} ({Math.abs(pct).toFixed(2)}%)
    </span>
  );
}
function PctBadge({
  a,
  b,
  compact = false,
}: {
  a: number;
  b: number;
  compact?: boolean;
}) {
  const { pct } = change(a, b);
  return (
    <span
      className={
        "gain " +
        (compact ? "!text-[11px] !py-0.5 !px-1.5 " : "") +
        (pct < 0 ? "loss" : "")
      }
    >
      {!compact && (pct < 0 ? <ArrowDownRight /> : <ArrowUpRight />)}
      {pct < 0 ? "−" : "+"}
      {Math.abs(pct).toFixed(2)}%
    </span>
  );
}
export default function Page() {
  const [data, setData] = useState<{ demo: boolean; rows: Quote[] }>(),
    [error, fail] = useState(false),
    [busy, spin] = useState(false);
  const [purity, pick] = useState("24K"),
    [goldUnit, setGoldUnit] = useState("g"),
    [unit, weigh] = useState("g"),
    [mode, select] = useState(0),
    [analysisMetal, setAnalysisMetal] = useState<0 | 1>(0),
    [range, filter] = useState("1M"),
    [tab, go] = useState(0),
    [page, turn] = useState(0),
    [amount, invest] = useState("100000"),
    [start, since] = useState("");
  async function refresh() {
    spin(true);
    try {
      const r = await fetch("/api/prices", { cache: "no-store" });
      if (!r.ok) throw Error();
      setData(await r.json());
      fail(false);
    } catch {
      fail(true);
    } finally {
      spin(false);
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 300000);
    return () => clearInterval(t);
  }, []);
  if (!data)
    return (
      <main className="text-center py-32">
        {error ? (
          <>
            <p>Benchmark history unavailable</p>
            <Button className="p-3 mt-3" onClick={refresh}>
              Retry
            </Button>
          </>
        ) : (
          "Loading bullion prices…"
        )}
      </main>
    );
  const { rows, demo } = data,
    last = rows.at(-1)!,
    subset = windowed(rows, range),
    daily = windowed(rows, "1D");
  const prices = [
    (q: Quote) =>
      (purity === "24K" ? q.g999 : purity === "22K" ? q.g916 : q.g750) /
      (goldUnit === "g" ? 10 : 1),
    (q: Quote) => q.s999 / (unit === "kg" ? 1 : 1000),
  ];
  const units = [goldUnit, unit],
    times = subset.map((q) => Date.parse(q.at) / 1000);
  const values = prices.map((f) =>
    subset.map((q) => (mode === 2 ? change(f(subset[0]), f(q)).pct : f(q))),
  );
  const fmt = (n: number) => (mode === 2 ? n.toFixed(2) + "%" : money(n));
  const stamp = new Date(last.at).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const reverse = [...rows].reverse();
  function download() {
    const csv = [
      [
        demo ? "DEMO date IST" : "IBJA date IST",
        "Session",
        "Timestamp UTC",
        "Gold " + purity + " INR/" + goldUnit,
        "Silver INR/" + unit,
      ],
      ...reverse.map((q) => [
        day(new Date(q.at)),
        q.session,
        q.at,
        ...prices.map((f) => f(q)),
      ]),
    ]
      .map((r) => r.join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = (demo ? "DEMO" : "IBJA") + "-bullion.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const initial =
    start || day(new Date(rows[Math.max(0, rows.length - 45)].at));
  const purchase = reverse.find((q) => day(new Date(q.at)) <= initial);
  const headings = [
    "Market overview",
    "Market analysis",
    "Historical data",
    "Return calculator",
  ];
  const history = (
    <section className="panel">
      <div className="row">
        <h2>Historical prices</h2>
        {!tab && <button onClick={() => navigate(2)}>View all →</button>}
      </div>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Session</th>
              <th>Gold · {purity} / {goldUnit}</th>
              <th>Silver / {unit}</th>
            </tr>
          </thead>
          <tbody>
            {reverse
              .slice(tab ? page * 12 : 0, tab ? page * 12 + 12 : 5)
              .map((q) => (
                <tr key={q.at}>
                  <td>{date(q)}</td>
                  <td>{q.session}</td>
                  {prices.map((f, i) => (
                    <td key={i}>{money(f(q))}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!!tab && (
        <div className="row mt-4">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            ← Previous
          </button>
          {page + 1} / {Math.ceil(rows.length / 12)}
          <button
            disabled={(page + 1) * 12 >= rows.length}
            onClick={() => turn(page + 1)}
          >
            Next →
          </button>
        </div>
      )}
    </section>
  );
  function navigate(i: number) {
    go(i);
    turn(0);
    window.scrollTo(0, 0);
  }
  const controls = prices.map((_, i) =>
    i === 0 ? (
      <div className="flex items-center gap-2" key={i}>
        <label className="picker">
          <select
            aria-label="Gold purity"
            value={purity}
            onChange={(e) => pick(e.target.value)}
          >
            {["24K", "22K", "18K"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
        <label className="picker">
          <select
            aria-label="Gold unit"
            value={goldUnit}
            onChange={(e) => setGoldUnit(e.target.value)}
          >
            {["g", "10 g"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
    ) : (
      <label className="picker" key={i}>
        <select
          aria-label="Silver unit"
          value={unit}
          onChange={(e) => weigh(e.target.value)}
        >
          {["g", "kg"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <ChevronDown size={14} />
      </label>
    ),
  );
  return (
    <>
      <header>
        <div className="shell row">
          <button className="brand" onClick={() => navigate(0)}>
            <svg width="34" height="34" viewBox="0 0 36 34">
              <path fill="#deab36" d="M13 3h10l4 12H9Z" />
              <path fill="#b78114" d="M5 18h10l3 12H1Z" />
              <path fill="#eabb4d" d="M21 18h10l4 12H18Z" />
            </svg>
            BullionDesk
          </button>
          <nav>
            {[LayoutDashboard, BarChart2, History, Calculator].map(
              (Icon, i) => (
                <button
                  key={i}
                  aria-pressed={tab === i}
                  onClick={() => navigate(i)}
                >
                  <Icon />
                  {["Overview", "Analysis", "Historical data", "Calculator"][i]}
                </button>
              ),
            )}
          </nav>
          <div className="flex items-center gap-4">
            <span className="badge">
              <i />
              {demo ? "Demo data" : "IBJA"}
            </span>
            <b className="hidden sm:block border-l border-gray-200 pl-4">
              🇮🇳  INR
            </b>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="row heading">
          <div>
            <h1>{headings[tab]}</h1>
            <p className="flex items-center gap-2">
              <Clock3 />
              Last updated {date(last)}, {stamp.toUpperCase()} IST{" "}
              <button aria-label="Refresh prices" onClick={refresh}>
                <RefreshCw className={busy ? "animate-spin" : ""} />
              </button>
            </p>
          </div>
          <Button className="export" onClick={download}>
            <Download />
            Export CSV
          </Button>
        </div>
        {(error || Date.now() - Date.parse(last.at) > 86400000) && (
          <p role="alert" className="mb-4">
            {error ? "Refresh failed. " : ""}Showing the last available session.
            Prices may be stale.
          </p>
        )}
        {tab !== 0 && (
          <div className="flex flex-wrap gap-3 items-center mb-5">
            Gold {controls[0]} Silver {controls[1]}
          </div>
        )}
        {tab === 0 ? (
          <>
            <div className="grid md:grid-cols-2 gap-5">
              {prices.map((f, i) => (
                <section key={i} className={"panel quote metal" + i}>
                  <div className="row gap-2">
                    <div className="flex flex-wrap gap-3 items-center">
                      <Bars i={i} />
                      <h2>{names[i]}</h2>
                      {controls[i]}
                    </div>
                    <span className="session">{last.session} rate</span>
                  </div>
                  <div className="price">
                    {money(f(last))} <small>/ {units[i]}</small>
                  </div>
                  {daily.length > 1 ? (
                    <Gain a={f(daily[0])} b={f(last)} />
                  ) : (
                    "No prior rate"
                  )}{" "}
                  <small>1D</small>
                  <Spark i={i} data={rows.slice(-46).map(f)} />
                </section>
              ))}
            </div>
            <div className="tools !mt-5 !mb-4">
              <div className="segments w-fit max-md:w-full">
                {names.map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={mode === i}
                    onClick={() => select(i)}
                  >
                    {i === 2 ? (
                      <ChartNoAxesCombined />
                    ) : (
                      <i style={{ background: colors[i] }} />
                    )}
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              aria-label="Period price summaries"
            >
              {summaryWindows.map(({ key, title }) => {
                const periodRows = windowed(rows, key);
                const activeIndices = mode === 2 ? [0, 1] : [mode];
                return (
                  <section key={key} className="panel !p-4">
                    <div className="row gap-2 mb-3">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[#171d29]">
                          {title}
                        </h3>
                        <small>
                          {mode === 2
                            ? `Gold (${purity}/${goldUnit}) & Silver (/${unit})`
                            : `${names[mode]}${mode === 0 ? ` · ${purity}` : ""} / ${units[mode]}`}
                        </small>
                      </div>
                      {mode !== 2 && periodRows.length > 1 && (
                        <PctBadge
                          a={prices[mode](periodRows[0])}
                          b={prices[mode](last)}
                        />
                      )}
                    </div>
                    <div className="space-y-3">
                      {activeIndices.map((i) => {
                        const stats = analyzePeriod(rows, prices[i], key);
                        return (
                          <div
                            key={i}
                            className={
                              mode === 2 && i === 1
                                ? "pt-2 border-t border-[#eceef2]"
                                : ""
                            }
                          >
                            {mode === 2 && (
                              <div className="row gap-2 mb-1.5">
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#171d29]">
                                  <i style={{ background: colors[i] }} />
                                  {names[i]}
                                </span>
                                {periodRows.length > 1 && (
                                  <PctBadge
                                    a={prices[i](periodRows[0])}
                                    b={prices[i](last)}
                                    compact
                                  />
                                )}
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <p className="flex items-center gap-1 text-xs mb-0.5">
                                  <ArrowUp size={13} color="#07966a" />
                                  Highest
                                </p>
                                <strong className="text-[15px] font-semibold">
                                  {stats ? money(stats.high) : "—"}
                                </strong>
                              </div>
                              <div>
                                <p className="flex items-center gap-1 text-xs mb-0.5">
                                  <ArrowDown size={13} color="#dc4040" />
                                  Lowest
                                </p>
                                <strong className="text-[15px] font-semibold">
                                  {stats ? money(stats.low) : "—"}
                                </strong>
                              </div>
                            </div>
                            {stats && stats.count > 1 && (
                              <RangeBar
                                pct={stats.positionPct}
                                color={colors[i]}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
            <section className="panel !p-4 mt-4">
              {(() => {
                const targetIdx = mode === 1 ? 1 : 0;
                const label =
                  targetIdx === 0 ? `Gold (${purity})` : "Silver";
                const insights = buildInsights(
                  rows,
                  prices[targetIdx],
                  label,
                  units[targetIdx],
                  money,
                  dateFromIso,
                );
                const topInsight =
                  insights.find((x) => x.range === "1M") ?? insights[0];
                return (
                  <div className="row flex-wrap gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge">
                        <i />
                        {topInsight ? topInsight.badge : "Insight"}
                      </span>
                      <span className="text-[13px] font-medium text-[#171d29]">
                        {topInsight
                          ? topInsight.headline
                          : `${label} market analysis available`}
                      </span>
                    </div>
                    <button
                      className="text-[13px] font-medium text-[#94650c]"
                      onClick={() => navigate(1)}
                    >
                      Open full analysis →
                    </button>
                  </div>
                );
              })()}
            </section>
            <section className="panel trend">
              <div className="row">
                <h2>Price trends</h2>
                <div className="dates">
                  <CalendarDays />
                  {date(subset[0])} – {date(last)}
                </div>
              </div>
              <div className="row tools !justify-end">
                <div className="ranges">
                  {ranges.map((v) => {
                    const available = hasRangeData(rows, v);
                    return (
                      <button
                        key={v}
                        aria-pressed={v === range}
                        disabled={!available}
                        title={
                          available
                            ? undefined
                            : `Requires history earlier than ${date(rows[0])}`
                        }
                        onClick={() => filter(v)}
                      >
                        {v}
                      </button>
                    );
                  })}
                </div>
              </div>
              {(!hasRangeData(rows, "1Y") || !hasRangeData(rows, "5Y")) && (
                <p className="mb-3">
                  Available history starts {date(rows[0])}. Longer windows
                  (1Y/5Y) unlock as database history accumulates.
                </p>
              )}
              {mode === 2 && (
                <div className="flex flex-wrap gap-5 mb-4">
                  {prices.map((f, i) => (
                    <b key={i} className="flex items-center gap-2">
                      <i style={{ background: colors[i] }} />
                      {names[i]} <Gain a={f(subset[0])} b={f(last)} />
                    </b>
                  ))}
                </div>
              )}
              <Chart {...{ times, values, mode }} />
              {(mode === 2 ? [0, 1] : [mode]).map((i) => {
                const v = values[i],
                  f = prices[i];
                return (
                  <div className="stats" key={i}>
                    <div>
                      <p>
                        {names[i]} · {range} change
                      </p>
                      {v.length > 1 ? (
                        <Gain a={f(subset[0])} b={f(last)} />
                      ) : (
                        "—"
                      )}
                    </div>
                    <div>
                      <p>
                        <ArrowUp color="#07966a" />
                        Highest
                      </p>
                      {fmt(Math.max(...v))}
                    </div>
                    <div>
                      <p>
                        <ArrowDown color="#dc4040" />
                        Lowest
                      </p>
                      {fmt(Math.min(...v))}
                    </div>
                    <div>
                      <p>Average</p>
                      {fmt(v.reduce((a, b) => a + b, 0) / v.length)}
                    </div>
                  </div>
                );
              })}
            </section>
            {history}
          </>
        ) : tab === 1 ? (
          (() => {
            const metalLabel =
              analysisMetal === 0 ? `Gold (${purity})` : "Silver";
            const insights = buildInsights(
              rows,
              prices[analysisMetal],
              metalLabel,
              units[analysisMetal],
              money,
              dateFromIso,
            );
            const comparison = analyzeGoldSilverRatio(rows);
            const intraday = analyzeIntraday(rows);
            return (
              <div className="space-y-5">
                <div className="tools !my-0">
                  <div className="segments w-fit max-md:w-full">
                    {[0, 1].map((i) => (
                      <button
                        key={i}
                        aria-pressed={analysisMetal === i}
                        onClick={() => setAnalysisMetal(i as 0 | 1)}
                      >
                        <i style={{ background: colors[i] }} />
                        {i === 0 ? `Gold · ${purity} / ${goldUnit}` : `Silver / ${unit}`}
                      </button>
                    ))}
                  </div>
                </div>

                <section className="panel">
                  <div className="row flex-wrap gap-2 mb-4">
                    <div>
                      <h2>{metalLabel} price position</h2>
                      <p>
                        Comparing today&apos;s rate ({money(prices[analysisMetal](last))} /{" "}
                        {units[analysisMetal]}) against recent windows
                      </p>
                    </div>
                    <span className="badge">
                      <i />
                      {demo ? "Demo data" : `Live IBJA · ${last.session}`}
                    </span>
                  </div>
                  <div className="grid md:grid-cols-3 gap-4">
                    {insights.map((item) => {
                      const badgeCls =
                        item.tone === "low"
                          ? "gain"
                          : item.tone === "high"
                            ? "gain loss"
                            : "badge";
                      return (
                        <div
                          key={item.range}
                          className="rounded-xl border border-[#e6e8ec] p-4 bg-[#fafbfc]"
                        >
                          <div className="row gap-2 mb-2">
                            <span className="font-semibold text-[#171d29]">
                              {item.label}
                            </span>
                            <span className={badgeCls}>{item.badge}</span>
                          </div>
                          <p className="text-[#171d29] font-medium text-[14px] leading-snug mb-2">
                            {item.headline}
                          </p>
                          <p className="text-xs leading-relaxed mb-3">
                            {item.detail}
                          </p>
                          <RangeBar
                            pct={item.analysis.positionPct}
                            color={colors[analysisMetal]}
                          />
                          <div className="row text-[11px] text-[#707989] mt-1.5">
                            <span>Low {money(item.analysis.low)}</span>
                            <span>
                              {Math.round(item.analysis.positionPct)}% of range
                            </span>
                            <span>High {money(item.analysis.high)}</span>
                          </div>
                          <div className="row text-xs mt-3 pt-2.5 border-t border-[#e6e8ec]">
                            <span className="text-[#707989]">From peak</span>
                            <strong className="text-[#171d29]">
                              {item.analysis.pctFromHigh.toFixed(2)}%
                            </strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {comparison && (
                  <section className="panel">
                    <div className="row flex-wrap gap-2 mb-4">
                      <div>
                        <h2>Gold vs. Silver comparison</h2>
                        <p>
                          Gold-to-Silver ratio (grams of Silver equal to 1g 24K Gold) &amp; relative returns
                        </p>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-4 mb-5">
                      <div className="rounded-xl border border-[#e6e8ec] p-4">
                        <p className="text-xs mb-1">Current Gold/Silver ratio</p>
                        <strong className="text-2xl font-bold text-[#171d29]">
                          {comparison.currentRatio.toFixed(2)}×
                        </strong>
                        <p className="text-xs mt-1">
                          1g 24K Gold ≈ {comparison.currentRatio.toFixed(1)}g Silver
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#e6e8ec] p-4">
                        <p className="text-xs mb-1">1M average ratio</p>
                        <strong className="text-2xl font-bold text-[#171d29]">
                          {comparison.avg1MRatio.toFixed(2)}×
                        </strong>
                        <p className="text-xs mt-1">
                          Today is{" "}
                          {comparison.currentRatio >= comparison.avg1MRatio
                            ? "above"
                            : "below"}{" "}
                          1M average
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#e6e8ec] p-4">
                        <p className="text-xs mb-1">3M average ratio</p>
                        <strong className="text-2xl font-bold text-[#171d29]">
                          {comparison.avg3MRatio.toFixed(2)}×
                        </strong>
                        <p className="text-xs mt-1">
                          Today is{" "}
                          {comparison.currentRatio >= comparison.avg3MRatio
                            ? "above"
                            : "below"}{" "}
                          3M average
                        </p>
                      </div>
                    </div>
                    <div className="grid md:grid-cols-3 gap-4">
                      {comparison.windows.map((w) => (
                        <div
                          key={w.range}
                          className="rounded-xl border border-[#e6e8ec] p-4"
                        >
                          <div className="row mb-3">
                            <span className="font-semibold text-[#171d29]">
                              {w.label}
                            </span>
                            <span className="text-xs font-medium text-[#707989]">
                              Leader: {w.leader}
                            </span>
                          </div>
                          <div className="space-y-2 text-xs">
                            <div className="row">
                              <span className="flex items-center gap-1.5">
                                <i style={{ background: colors[0] }} />
                                Gold 24K
                              </span>
                              <span
                                className={
                                  "gain !py-0.5 !px-1.5 " +
                                  (w.goldPct < 0 ? "loss" : "")
                                }
                              >
                                {w.goldPct < 0 ? "−" : "+"}
                                {Math.abs(w.goldPct).toFixed(2)}%
                              </span>
                            </div>
                            <div className="row">
                              <span className="flex items-center gap-1.5">
                                <i style={{ background: colors[1] }} />
                                Silver 999
                              </span>
                              <span
                                className={
                                  "gain !py-0.5 !px-1.5 " +
                                  (w.silverPct < 0 ? "loss" : "")
                                }
                              >
                                {w.silverPct < 0 ? "−" : "+"}
                                {Math.abs(w.silverPct).toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {intraday && (
                  <section className="panel">
                    <h2>AM vs. PM session swing</h2>
                    <p className="mb-4">
                      Latest full trading day ({dateFromIso(intraday.latestPm.at)})
                      compared with the {intraday.pairedDays}-day average AM–PM move
                    </p>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-[#e6e8ec] p-4">
                        <div className="row mb-2">
                          <span className="flex items-center gap-2 font-semibold text-[#171d29]">
                            <i style={{ background: colors[0] }} />
                            Gold {purity}
                          </span>
                          <span
                            className={
                              "gain " +
                              (intraday.latestGoldSwingPct < 0 ? "loss" : "")
                            }
                          >
                            {intraday.latestGoldSwingPct < 0 ? "−" : "+"}
                            {Math.abs(intraday.latestGoldSwingPct).toFixed(2)}%
                          </span>
                        </div>
                        <p className="text-xs">
                          AM {money(prices[0](intraday.latestAm))} → PM{" "}
                          {money(prices[0](intraday.latestPm))} / {goldUnit} · Avg
                          daily swing: ±{intraday.avg30dGoldSwingPct.toFixed(2)}%
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#e6e8ec] p-4">
                        <div className="row mb-2">
                          <span className="flex items-center gap-2 font-semibold text-[#171d29]">
                            <i style={{ background: colors[1] }} />
                            Silver 999
                          </span>
                          <span
                            className={
                              "gain " +
                              (intraday.latestSilverSwingPct < 0 ? "loss" : "")
                            }
                          >
                            {intraday.latestSilverSwingPct < 0 ? "−" : "+"}
                            {Math.abs(intraday.latestSilverSwingPct).toFixed(2)}%
                          </span>
                        </div>
                        <p className="text-xs">
                          AM {money(prices[1](intraday.latestAm))} → PM{" "}
                          {money(prices[1](intraday.latestPm))} / {unit} · Avg
                          daily swing: ±{intraday.avg30dSilverSwingPct.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                <p className="text-xs">
                  Descriptive historical comparison only — not financial or
                  investment advice.
                </p>
              </div>
            );
          })()
        ) : tab === 2 ? (
          history
        ) : (
          <section className="panel">
            <div className="grid sm:grid-cols-2 gap-6">
              <label>
                Investment (₹)
                <input
                  type="number"
                  min="1"
                  max="1000000000000"
                  value={amount}
                  onChange={(e) => invest(e.target.value)}
                />
              </label>
              <label>
                Purchase date
                <input
                  type="date"
                  value={initial}
                  min={day(new Date(rows[0].at))}
                  max={day(new Date(last.at))}
                  onChange={(e) => since(e.target.value)}
                />
              </label>
            </div>
            {purchase &&
            +amount > 0 &&
            +amount <= 1e12 &&
            initial <= day(new Date(last.at)) ? (
              <>
                <p>
                  Using {date(purchase)} {purchase.session}, the last available
                  rate on or before purchase. Excludes taxes and charges.
                </p>
                {prices.map((f, i) => {
                  const total = (+amount * f(last)) / f(purchase);
                  return (
                    <div key={i} className="row mt-8 flex-wrap gap-3">
                      <h2>{names[i]} today</h2>
                      <strong>{money(total)}</strong>
                      <Gain a={+amount} b={total} />
                    </div>
                  );
                })}
              </>
            ) : (
              <p>Enter a valid amount and date within the history.</p>
            )}
          </section>
        )}
        <footer>
          {demo
            ? "Demonstration only. All prices are simulated."
            : "IBJA physical benchmarks in INR. No MCX futures."}{" "}
          · Charts by <a href="https://www.tradingview.com/">TradingView</a>
        </footer>
      </main>
    </>
  );
}
