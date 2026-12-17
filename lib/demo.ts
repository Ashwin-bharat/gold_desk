import { day, Quote } from "./prices";
// Synthetic series only, independently generated from a fixed seed.
export function demo() {
  let seed = 12,
    g = 47500,
    s = 58500;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows: Quote[] = [];
  const end = Date.parse(day(new Date()));
  for (
    let i = Math.floor((end - Date.UTC(2021, 10, 11)) / 86400000);
    i >= 0;
    i--
  ) {
    const date = new Date(end - i * 86400000);
    if ([0, 6].includes(date.getUTCDay())) continue;
    for (const session of ["AM", "PM"] as const) {
      const at =
        date.toISOString().slice(0, 10) +
        (session === "AM" ? "T06:30" : "T12:00") +
        ":00Z";
      if (Date.parse(at) > Date.now()) continue;
      g = Math.round(g * (1.00029 + (random() - 0.5) * 0.012));
      s = Math.round(s * (1.00024 + (random() - 0.5) * 0.018));
      rows.push({
        at,
        session,
        g999: g,
        g916: Math.round(g * 0.916),
        g750: Math.round(g * 0.75),
        s999: s,
      });
    }
  }
  return rows.filter((r) => Date.parse(r.at) >= end - 1860 * 86400000);
}
