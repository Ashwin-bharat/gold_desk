import { change, day, hasRangeData, Quote, windowed } from "./prices";

export type PeriodAnalysis = {
  range: string;
  current: number;
  start: number;
  high: number;
  highAt: string;
  low: number;
  lowAt: string;
  avg: number;
  pctChange: number;
  pctFromHigh: number;
  pctFromLow: number;
  pctFromAvg: number;
  positionPct: number;
  isPeriodLow: boolean;
  isPeriodHigh: boolean;
  count: number;
};

export type InsightTone = "low" | "high" | "neutral";

export type PriceInsight = {
  range: string;
  label: string;
  tone: InsightTone;
  badge: string;
  headline: string;
  detail: string;
  analysis: PeriodAnalysis;
};

export type GoldSilverComparison = {
  currentRatio: number;
  avg1MRatio: number;
  avg3MRatio: number;
  windows: Array<{
    range: string;
    label: string;
    goldPct: number;
    silverPct: number;
    leader: "Gold" | "Silver" | "Tie";
  }>;
};

export type IntradayAnalysis = {
  latestDay: string;
  latestAm: Quote;
  latestPm: Quote;
  latestGoldSwingPct: number;
  latestSilverSwingPct: number;
  avg30dGoldSwingPct: number;
  avg30dSilverSwingPct: number;
  pairedDays: number;
};

export function analyzePeriod(
  rows: Quote[],
  getPrice: (q: Quote) => number,
  range: string,
): PeriodAnalysis | null {
  const period = windowed(rows, range);
  if (!period.length) return null;

  const last = period[period.length - 1];
  const current = getPrice(last);
  const start = getPrice(period[0]);

  let high = -Infinity;
  let highAt = last.at;
  let low = Infinity;
  let lowAt = last.at;
  let sum = 0;

  for (const row of period) {
    const val = getPrice(row);
    sum += val;
    if (val >= high) {
      high = val;
      highAt = row.at;
    }
    if (val <= low) {
      low = val;
      lowAt = row.at;
    }
  }

  const avg = sum / period.length;
  const pctChange = period.length > 1 ? change(start, current).pct : 0;
  const pctFromHigh = change(high, current).pct;
  const pctFromLow = change(low, current).pct;
  const pctFromAvg = change(avg, current).pct;
  const span = high - low;
  const positionPct =
    span > 0 ? Math.max(0, Math.min(100, ((current - low) / span) * 100)) : 50;

  return {
    range,
    current,
    start,
    high,
    highAt,
    low,
    lowAt,
    avg,
    pctChange,
    pctFromHigh,
    pctFromLow,
    pctFromAvg,
    positionPct,
    isPeriodLow: current <= low,
    isPeriodHigh: current >= high,
    count: period.length,
  };
}

export function buildInsights(
  rows: Quote[],
  getPrice: (q: Quote) => number,
  metalName: string,
  unitLabel: string,
  formatMoney: (n: number) => string,
  formatDate: (iso: string) => string,
): PriceInsight[] {
  const specs = [
    { range: "1W", label: "Past 1 Week" },
    { range: "1M", label: "Past 1 Month" },
    { range: "3M", label: "Past 3 Months" },
    ...(hasRangeData(rows, "1Y")
      ? [{ range: "1Y", label: "Past 1 Year" }]
      : []),
    ...(hasRangeData(rows, "5Y")
      ? [{ range: "5Y", label: "Past 5 Years" }]
      : []),
  ];

  const out: PriceInsight[] = [];
  for (const { range, label } of specs) {
    const a = analyzePeriod(rows, getPrice, range);
    if (!a || a.count < 2) continue;

    let tone: InsightTone = "neutral";
    let badge = "Mid-range";
    let headline = `${metalName} is ${Math.abs(a.pctFromAvg).toFixed(2)}% ${a.pctFromAvg < 0 ? "below" : "above"} its ${range} average`;

    if (a.isPeriodLow) {
      tone = "low";
      badge = `${range} Low`;
      headline = `Today is the lowest ${metalName} price in the ${label.toLowerCase()}`;
    } else if (a.positionPct <= 25) {
      tone = "low";
      badge = `Near ${range} Low`;
      headline = `${metalName} is trading near its ${range} low (${a.pctFromLow.toFixed(2)}% above ${formatMoney(a.low)})`;
    } else if (a.isPeriodHigh) {
      tone = "high";
      badge = `${range} High`;
      headline = `Today is the highest ${metalName} price in the ${label.toLowerCase()}`;
    } else if (a.positionPct >= 75) {
      tone = "high";
      badge = `Near ${range} High`;
      headline = `${metalName} is trading near its ${range} high (${Math.abs(a.pctFromHigh).toFixed(2)}% below ${formatMoney(a.high)})`;
    }

    const detail = `Current ${formatMoney(a.current)}/${unitLabel} vs ${range} avg ${formatMoney(a.avg)}/${unitLabel}. Range: ${formatMoney(a.low)} (${formatDate(a.lowAt)}) – ${formatMoney(a.high)} (${formatDate(a.highAt)}).`;

    out.push({
      range,
      label,
      tone,
      badge,
      headline,
      detail,
      analysis: a,
    });
  }

  return out;
}

function gsr(q: Quote): number {
  return (q.g999 * 100) / q.s999;
}

export function analyzeGoldSilverRatio(
  rows: Quote[],
): GoldSilverComparison | null {
  if (!rows.length) return null;
  const last = rows[rows.length - 1];
  const currentRatio = gsr(last);

  const m1 = windowed(rows, "1M");
  const m3 = windowed(rows, "3M");
  const avg1MRatio =
    m1.reduce((acc, r) => acc + gsr(r), 0) / Math.max(1, m1.length);
  const avg3MRatio =
    m3.reduce((acc, r) => acc + gsr(r), 0) / Math.max(1, m3.length);

  const windowSpecs = [
    { range: "1W", label: "1 Week" },
    { range: "1M", label: "1 Month" },
    { range: "3M", label: "3 Months" },
  ];

  const windows = windowSpecs.map(({ range, label }) => {
    const sub = windowed(rows, range);
    const goldPct =
      sub.length > 1 ? change(sub[0].g999, last.g999).pct : 0;
    const silverPct =
      sub.length > 1 ? change(sub[0].s999, last.s999).pct : 0;
    const leader: "Gold" | "Silver" | "Tie" =
      Math.abs(goldPct - silverPct) < 0.01
        ? "Tie"
        : goldPct > silverPct
          ? "Gold"
          : "Silver";
    return { range, label, goldPct, silverPct, leader };
  });

  return { currentRatio, avg1MRatio, avg3MRatio, windows };
}

export function analyzeIntraday(rows: Quote[]): IntradayAnalysis | null {
  const byDay = new Map<string, { am?: Quote; pm?: Quote }>();
  for (const r of rows) {
    const d = day(new Date(r.at));
    const entry = byDay.get(d) ?? {};
    if (r.session === "AM") entry.am = r;
    else entry.pm = r;
    byDay.set(d, entry);
  }

  const paired = Array.from(byDay.entries())
    .filter(([, v]) => v.am && v.pm)
    .map(([tradeDay, v]) => ({
      tradeDay,
      am: v.am!,
      pm: v.pm!,
      goldSwingPct: change(v.am!.g999, v.pm!.g999).pct,
      silverSwingPct: change(v.am!.s999, v.pm!.s999).pct,
    }))
    .sort((a, b) => a.tradeDay.localeCompare(b.tradeDay));

  if (!paired.length) return null;
  const latest = paired[paired.length - 1];
  const recent = paired.slice(-30);
  const avg30dGoldSwingPct =
    recent.reduce((acc, p) => acc + Math.abs(p.goldSwingPct), 0) /
    recent.length;
  const avg30dSilverSwingPct =
    recent.reduce((acc, p) => acc + Math.abs(p.silverSwingPct), 0) /
    recent.length;

  return {
    latestDay: latest.tradeDay,
    latestAm: latest.am,
    latestPm: latest.pm,
    latestGoldSwingPct: latest.goldSwingPct,
    latestSilverSwingPct: latest.silverSwingPct,
    avg30dGoldSwingPct,
    avg30dSilverSwingPct,
    pairedDays: recent.length,
  };
}
