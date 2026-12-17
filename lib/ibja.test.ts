import test from "node:test";
import assert from "node:assert/strict";
import {
  filterIbjaRange,
  getCachedIbjaQuotes,
  isValidIsoDate,
  parseIbjaHtml,
  resetIbjaCacheForTests,
} from "./ibja";
import { GET as getPrices } from "../app/api/prices/route";
import { GET as getFeed } from "../app/api/feed/route";
import { GET as getCron } from "../app/api/cron/route";

const sampleHtml = `
<html>
  <body>
    <input id="HdnGold" value='{"labels":["11/12/2026","14/12/2026"],"purity999":[127241,125780],"purity916":[116553,115214]}' />
    <input id="HdnSilver" value='{"labels":["11/12/2026","14/12/2026"],"silverRate":[152967,148282]}' />

    <span id="lblGold999_AM">125956</span>
    <span id="lblGold916_AM">115376</span>
    <span id="lblGold750_AM">94467</span>
    <span id="lblSilver999_AM">148001</span>

    <span id="lblGold999_PM"></span>
    <span id="lblGold916_PM"></span>
    <span id="lblGold750_PM"></span>
    <span id="lblSilver999_PM"></span>

    <div id="tab-am">
      <table>
        <tbody>
          <tr>
            <td>14/12/2026</td>
            <td>126178</td>
            <td>125673</td>
            <td>115579</td>
            <td>94634</td>
            <td>73814</td>
            <td>149999</td>
            <td>46013</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div id="tab-pm">
      <table>
        <tbody>
          <tr>
            <td>14/12/2026</td>
            <td>125780</td>
            <td>125276</td>
            <td>115214</td>
            <td>94335</td>
            <td>73581</td>
            <td>148282</td>
            <td>45897</td>
          </tr>
          <tr>
            <td>10/12/2026</td>
            <td>65000</td>
            <td>64500</td>
            <td>59500</td>
            <td>48750</td>
            <td>38025</td>
            <td>85000</td>
          </tr>
        </tbody>
      </table>
    </div>
  </body>
</html>
`;

test("parseIbjaHtml merges chart, AM/PM tables, and live weekday session", () => {
  const now = new Date("2026-12-15T14:00:00+05:30");
  const rows = parseIbjaHtml(sampleHtml, now);

  assert.equal(rows.length, 5);
  assert.deepEqual(
    rows.map((r) => `${r.at}|${r.session}`),
    [
      "2026-12-10T17:30:00+05:30|PM",
      "2026-12-11T17:30:00+05:30|PM",
      "2026-12-14T12:00:00+05:30|AM",
      "2026-12-14T17:30:00+05:30|PM",
      "2026-12-15T12:00:00+05:30|AM",
    ],
  );
  // Chart PM for 2026-12-11 computes g750 = round(127241 * 0.75) = 95431
  assert.equal(rows[1].g750, 95431);
  // Exact table row for 2026-12-14 PM overrides chart data
  assert.equal(rows[3].g750, 94335);
  // Live AM for 2026-12-15
  assert.deepEqual(rows[4], {
    at: "2026-12-15T12:00:00+05:30",
    session: "AM",
    g999: 125956,
    g916: 115376,
    g750: 94467,
    s999: 148001,
  });
});

test("parseIbjaHtml ignores live labels before session time or on weekends", () => {
  const beforeAm = new Date("2026-12-15T11:00:00+05:30");
  assert.equal(
    parseIbjaHtml(sampleHtml, beforeAm).some((r) =>
      r.at.startsWith("2026-12-15"),
    ),
    false,
  );

  const weekend = new Date("2026-12-19T14:00:00+05:30");
  assert.equal(
    parseIbjaHtml(sampleHtml, weekend).some((r) =>
      r.at.startsWith("2026-12-19"),
    ),
    false,
  );
});

test("filterIbjaRange and isValidIsoDate filter by IST trade date", () => {
  assert.equal(isValidIsoDate("2026-12-15"), true);
  assert.equal(isValidIsoDate("2026-02-30"), false);

  const rows = parseIbjaHtml(sampleHtml, new Date("2026-12-15T14:00:00+05:30"));
  const ranged = filterIbjaRange(rows, "2026-12-14", "2026-12-14");
  assert.equal(ranged.length, 2);
  assert.equal(filterIbjaRange(rows, null, null, 2).length, 2);
});

test("getCachedIbjaQuotes caches and falls back to stale data on upstream failure", async () => {
  resetIbjaCacheForTests();
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls++;
    if (calls === 1) {
      return new Response(sampleHtml, { status: 200 });
    }
    return new Response("upstream error", { status: 502 });
  }) as typeof fetch;

  try {
    const first = await getCachedIbjaQuotes(60_000);
    const second = await getCachedIbjaQuotes(60_000);
    assert.equal(calls, 1);
    assert.equal(first.length, second.length);

    // Expire TTL -> fetch fails -> falls back to cached rows
    const fallback = await getCachedIbjaQuotes(0);
    assert.equal(calls, 2);
    assert.equal(fallback.length, first.length);
  } finally {
    globalThis.fetch = originalFetch;
    resetIbjaCacheForTests();
  }
});

test("/api/prices, /api/feed, and /api/cron handle live and auth modes", async () => {
  resetIbjaCacheForTests();
  const originalFetch = globalThis.fetch;
  const savedEnv = { ...process.env };

  globalThis.fetch = (async () =>
    new Response(sampleHtml, { status: 200 })) as typeof fetch;

  try {
    // /api/prices in demo mode
    process.env.DATA_MODE = "demo";
    delete process.env.DATABASE_URL;
    const demoRes = await getPrices();
    assert.equal(demoRes.status, 200);
    assert.equal((await demoRes.json()).demo, true);

    // /api/prices in live mode without DATABASE_URL -> direct IBJA
    process.env.DATA_MODE = "live";
    const liveRes = await getPrices();
    assert.equal(liveRes.status, 200);
    const liveBody = await liveRes.json();
    assert.equal(liveBody.demo, false);
    assert.ok(liveBody.rows.length >= 4);

    // /api/feed auth and contract
    delete process.env.FEED_KEY;
    assert.equal(
      (await getFeed(new Request("http://localhost:3000/api/feed"))).status,
      503,
    );
    process.env.FEED_KEY = "secret-feed";
    assert.equal(
      (await getFeed(new Request("http://localhost:3000/api/feed"))).status,
      401,
    );
    assert.equal(
      (
        await getFeed(
          new Request("http://localhost:3000/api/feed?from=bad", {
            headers: { Authorization: "Bearer secret-feed" },
          }),
        )
      ).status,
      400,
    );
    const feedRes = await getFeed(
      new Request(
        "http://localhost:3000/api/feed?from=2026-12-14&to=2026-12-14",
        {
          headers: { Authorization: "Bearer secret-feed" },
        },
      ),
    );
    assert.equal(feedRes.status, 200);
    const feedBody = await feedRes.json();
    assert.equal(feedBody.source, "IBJA");
    assert.equal(feedBody.market, "physical");
    assert.equal(feedBody.currency, "INR");
    assert.equal(feedBody.rows.length, 2);

    // /api/cron auth & missing DB
    process.env.CRON_SECRET = "cron-sec";
    assert.equal(
      (await getCron(new Request("http://localhost:3000/api/cron"))).status,
      401,
    );
    assert.equal(
      (
        await getCron(
          new Request("http://localhost:3000/api/cron", {
            headers: { Authorization: "Bearer cron-sec" },
          }),
        )
      ).status,
      503,
    );
  } finally {
    globalThis.fetch = originalFetch;
    resetIbjaCacheForTests();
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
  }
});
