export type Quote = {
  at: string;
  session: "AM" | "PM";
  g999: number;
  g916: number;
  g750: number;
  s999: number;
};
export const day = (date: Date) =>
  new Date(+date + 19800000).toISOString().slice(0, 10);
export const ranges = ["1D", "1W", "1M", "3M", "6M", "1Y", "5Y"];
export function change(a: number, b: number) {
  if (!(a > 0 && b > 0 && Number.isFinite(a + b))) throw Error("Invalid price");
  return { delta: b - a, pct: ((b - a) / a) * 100 };
}
export function rangeStart(end: string, range: string) {
  const d = new Date(end),
    n = parseInt(range);
  if (range === "1W") d.setUTCDate(d.getUTCDate() - 7);
  else {
    const date = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() - n * (range.endsWith("Y") ? 12 : 1), 1);
    d.setUTCMonth(d.getUTCMonth() + 1, 0);
    d.setUTCDate(Math.min(date, d.getUTCDate()));
  }
  return d.toISOString().slice(0, 10);
}
export function hasRangeData(rows: Quote[], range: string) {
  if (!rows.length) return false;
  if (range === "1D") return true;
  const first = day(new Date(rows[0].at));
  const last = day(new Date(rows.at(-1)!.at));
  if (range === "1W") return first < last;
  const idx = ranges.indexOf(range);
  if (idx <= 1) return true;
  return first < rangeStart(last, ranges[idx - 1]);
}
export function windowed(rows: Quote[], range: string) {
  const last = rows.at(-1);
  if (!last) return [];
  const end = day(new Date(last.at));
  if (range === "1D") {
    const i = rows.findIndex((r) => day(new Date(r.at)) === end);
    return rows.slice(Math.max(0, i - 1));
  }
  const since = rangeStart(end, range);
  return rows.filter((r) => day(new Date(r.at)) >= since);
}
