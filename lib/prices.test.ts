import test from "node:test";
import assert from "node:assert/strict";
import { change, windowed, day, hasRangeData, rangeStart } from "./prices";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
test("returns use starting price", () => {
  assert.deepEqual(change(80, 100), { delta: 20, pct: 25 });
  assert.equal(change(100, 80).pct, -20);
  assert.equal(change(80, 80).pct, 0);
  assert.throws(() => change(0, 1));
});
test("prior close, month end and IST", () => {
  const rows = ["2024-02-28", "2024-02-29", "2024-03-28", "2024-03-31"].map(
    (at) => ({
      at,
      session: "PM" as const,
      g999: 1,
      g916: 1,
      g750: 1,
      s999: 1,
    }),
  );
  assert.equal(windowed(rows, "1M").length, 3);
  assert.equal(windowed(rows, "1D")[0], rows[2]);
  assert.equal(day(new Date("2024-02-29T20:00Z")), "2024-03-01");
});
test("Postgres migration and demo isolation", async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;" +
      readFileSync("supabase/migrations/001_prices.sql", "utf8") +
      readFileSync("supabase/seed.sql", "utf8").repeat(2),
  );
  assert.equal((await db.query("select * from bullion")).rows.length, 2);
  assert.equal(
    (await db.query("select * from bullion where not demo")).rows.length,
    0,
  );
  await db.close();
});
test("both daily sessions share a previous close", () => {
  const rows = [
    "2025-01-03T12:00Z",
    "2025-01-06T06:00Z",
    "2025-01-06T12:00Z",
  ].map((at, i) => ({
    at,
    session: i === 1 ? ("AM" as const) : ("PM" as const),
    g999: 100 + i,
    g916: 90,
    g750: 75,
    s999: 100,
  }));
  const period = windowed(rows, "1D");
  assert.equal(change(period[0].g999, period.at(-1)!.g999).pct, 2);
  assert.equal(windowed([], "5Y").length, 0);
});
test("hasRangeData tracks coverage for 4M vs 5Y histories", () => {
  const fourMonths = [
    "2026-08-17T12:00:00+05:30",
    "2026-12-15T12:00:00+05:30",
  ].map((at) => ({
    at,
    session: "AM" as const,
    g999: 125000,
    g916: 115000,
    g750: 94000,
    s999: 148000,
  }));
  assert.equal(rangeStart("2026-12-15", "1Y"), "2025-12-15");
  assert.equal(rangeStart("2026-12-15", "5Y"), "2021-12-15");
  assert.equal(hasRangeData(fourMonths, "1D"), true);
  assert.equal(hasRangeData(fourMonths, "3M"), true);
  assert.equal(hasRangeData(fourMonths, "6M"), true);
  assert.equal(hasRangeData(fourMonths, "1Y"), false);
  assert.equal(hasRangeData(fourMonths, "5Y"), false);

  const fiveYears = [
    { ...fourMonths[0], at: "2021-11-11T12:00:00+05:30" },
    fourMonths[1],
  ];
  assert.equal(hasRangeData(fiveYears, "1Y"), true);
  assert.equal(hasRangeData(fiveYears, "5Y"), true);
});
