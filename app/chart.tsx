"use client";
import { useEffect, useRef } from "react";
import {
  AreaSeries,
  LineSeries,
  createChart,
  LineStyle,
  UTCTimestamp,
} from "lightweight-charts";
export const money = (x: number) =>
  "₹" + x.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const colors = ["#d59a18", "#8496b1"];
export function Chart({
  times,
  values,
  mode,
}: {
  times: number[];
  values: number[][];
  mode: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!,
      tooltip = tip.current!,
      compare = mode === 2;
    const fmt = (v: number) => (compare ? v.toFixed(2) + "%" : money(v));
    const date = (t: number) =>
      new Date(t * 1000).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
        ...(times.length > 500 ? { year: "2-digit" } : {}),
      });
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        textColor: "#717987",
        fontFamily: "Inter Variable",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { style: LineStyle.Dashed, color: "#e4e7eb" },
      },
      rightPriceScale: { visible: false },
      leftPriceScale: {
        visible: true,
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.09 },
      },
      timeScale: {
        borderVisible: false,
        tickMarkFormatter: (t: unknown) =>
          times.length <= 3
            ? date(Number(t)) +
              (new Date(Number(t) * 1000 + 19800000).getUTCHours() > 14
                ? " PM"
                : " AM")
            : date(Number(t)),
        minBarSpacing: 0.01,
      },
      localization: { priceFormatter: fmt },
      handleScroll: false,
      handleScale: false,
      crosshair: {
        horzLine: { visible: false, labelVisible: false },
        vertLine: { labelVisible: false, color: "#aaa" },
      },
    });
    const indices = compare ? [0, 1] : [mode];
    indices.forEach((i) => {
      const color = colors[i];
      const opts = {
        color,
        lineColor: color,
        lineWidth: 2 as const,
        topColor: color + "50",
        bottomColor: color + "02",
        priceLineVisible: false,
        lastValueVisible: false,
        pointMarkersVisible: times.length < 5,
      };
      const s = compare
        ? chart.addSeries(LineSeries, opts)
        : chart.addSeries(AreaSeries, opts);
      s.setData(
        times.map((t, j) => ({ time: t as UTCTimestamp, value: values[i][j] })),
      );
    });
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((p) => {
      if (!p.time || !p.point) {
        tooltip.hidden = true;
        return;
      }
      const j = times.indexOf(Number(p.time));
      if (j < 0) return;
      tooltip.hidden = false;
      tooltip.style.left =
        Math.max(0, Math.min(el.clientWidth - 165, p.point.x + 12)) + "px";
      tooltip.innerText =
        new Date(times[j] * 1000).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          dateStyle: "medium",
          timeStyle: "short",
        }) +
        "\n" +
        indices
          .map((i) => (i ? "Silver " : "Gold ") + fmt(values[i][j]))
          .join("\n");
    });
    return () => chart.remove();
  }, [times, values, mode]);
  return (
    <div className="relative">
      <div ref={box} className="h-[270px] md:h-[310px]" />
      <div
        hidden
        ref={tip}
        className="absolute z-10 top-3 bg-gray-900 text-white rounded-lg p-3 text-xs leading-5 pointer-events-none"
      />
    </div>
  );
}
export function Bars({ i }: { i: number }) {
  return (
    <svg
      width="48"
      height="42"
      viewBox="0 0 58 48"
      aria-hidden
      style={{
        filter: i
          ? "grayscale(1) contrast(.78) brightness(1.15) drop-shadow(0 2px 1px #0002)"
          : "drop-shadow(0 2px 1px #92540430)",
      }}
    >
      <defs>
        {[
          ["#e39b08", "#fff3ae", "#ffca3f"],
          ["#c27a00", "#ffe27b", "#e69b04"],
          ["#ffca35", "#ac6200", "#df9400"],
        ].map((cs, j) => (
          <linearGradient id={"bar" + i + j} key={j}>
            {cs.map((c, k) => (
              <stop key={c} offset={k / 2} stopColor={c} />
            ))}
          </linearGradient>
        ))}
      </defs>
      {[
        [1, 20],
        [25, 23],
        [13, 7],
      ].map(([x, y], j) => (
        <g
          key={j}
          transform={"translate(" + x + " " + y + ")"}
          stroke="#ffed9c"
          strokeWidth=".5"
          strokeLinejoin="round"
        >
          <path d="M3 9L16 1L30 4L17 12Z" fill={"url(#bar" + i + "0)"} />
          <path d="M3 9L17 12L20 22L0 18Z" fill={"url(#bar" + i + "1)"} />
          <path d="M17 12L30 4L32 13L20 22Z" fill={"url(#bar" + i + "2)"} />
        </g>
      ))}
    </svg>
  );
}
export function Spark({ i, data }: { i: number; data: number[] }) {
  const low = Math.min(...data),
    span = Math.max(...data) - low || 1;
  const d = data
    .map(
      (v, j) =>
        (j ? "L" : "M") +
        ((j * 198) / (data.length - 1 || 1) + 1) +
        " " +
        (64 - ((v - low) / span) * 60),
    )
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 200 80" preserveAspectRatio="none">
      <defs>
        <linearGradient id={"s" + i} x2="0" y2="1">
          <stop stopColor={colors[i]} stopOpacity=".28" />
          <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + " V80 H1Z"} fill={"url(#s" + i + ")"} />
      <path
        d={d}
        fill="none"
        stroke={colors[i]}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
