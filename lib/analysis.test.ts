import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeGoldSilverRatio,
  analyzeIntraday,
  analyzePeriod,
  buildInsights,
} from "./analysis";
import { Quote } from "./prices";

const sampleRows: Quote[] = [
  {
    at: "2026-11-16T12:00:00+05:30",
    session: "AM",
    g999: 130000,
    g916: 119080,
    g750: 97500,
    s999: 160000,
  },
  {
    at: "2026-11-16T17:30:00+05:30",
    session: "PM",
    g999: 131000,
    g916: 119996,
    g750: 98250,
    s999: 161000,
  },
  {
    at: "2026-12-09T17:30:00+05:30",
    session: "PM",
    g999: 128000,
    g916: 117248,
    g750: 96000,
    s999: 155000,
  },
  {
    at: "2026-12-14T12:00:00+05:30",
    session: "AM",
    g999: 126000,
    g916: 115416,
    g750: 94500,
    s999: 150000,
  },
  {
    at: "2026-12-14T17:30:00+05:30",
    session: "PM",
    g999: 125000,
    g916: 114500,
    g750: 93750,
    s999: 148000,
  },
  {
    at: "2026-12-15T12:00:00+05:30",
    session: "AM",
    g999: 124000,
    g916: 113584,
    g750: 93000,
    s999: 146000,
  },
];

test("analyzePeriod and buildInsights detect period lows and range position", () => {
  const get1gGold = (q: Quote) => q.g999 / 10;
  const m1 = analyzePeriod(sampleRows, get1gGold, "1M");
  assert.ok(m1);
  assert.equal(m1.high, 13100);
  assert.equal(m1.low, 12400);
  assert.equal(m1.isPeriodLow, true);
  assert.equal(m1.positionPct, 0);

  const insights = buildInsights(
    sampleRows,
    get1gGold,
    "Gold (24K)",
    "g",
    (n) => `₹${n}`,
    (iso) => iso.slice(0, 10),
  );
  assert.equal(insights.length, 3);
  assert.equal(insights[1].tone, "low");
  assert.equal(insights[1].badge, "1M Low");
  assert.match(insights[1].headline, /lowest Gold \(24K\) price in the past 1 month/);
});

test("analyzeGoldSilverRatio and analyzeIntraday compute ratio and swings", () => {
  const cmp = analyzeGoldSilverRatio(sampleRows);
  assert.ok(cmp);
  // 12400 / 146 = ~84.93
  assert.ok(Math.abs(cmp.currentRatio - (124000 * 100) / 146000) < 0.01);
  assert.equal(cmp.windows.length, 3);

  const intra = analyzeIntraday(sampleRows);
  assert.ok(intra);
  assert.equal(intra.latestDay, "2026-12-14");
  assert.equal(intra.pairedDays, 2);
  assert.ok(intra.latestGoldSwingPct < 0);
});
