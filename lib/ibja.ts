import * as cheerio from "cheerio";
import { day, Quote } from "./prices";

const DEFAULT_IBJA_URL = "https://www.ibjarates.com";
const MAX_INT32 = 2147483647;
const CACHE_TTL_MS = 5 * 60 * 1000;

function parseDateDDMMYYYY(raw: string): string | null {
  const match = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const year = Number(yyyy);
  const month = Number(mm);
  const dayNum = Number(dd);
  const check = new Date(Date.UTC(year, month - 1, dayNum));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== dayNum
  ) {
    return null;
  }
  return `${yyyy}-${mm}-${dd}`;
}

function parsePositiveInt(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    const rounded = Math.round(raw);
    return rounded > 0 && rounded <= MAX_INT32 ? rounded : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[,\s]/g, "");
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const rounded = Math.round(Number(cleaned));
  return rounded > 0 && rounded <= MAX_INT32 ? rounded : null;
}

function sessionTimestamp(tradeDay: string, session: "AM" | "PM"): string {
  return `${tradeDay}T${session === "AM" ? "12:00:00" : "17:30:00"}+05:30`;
}

function isValidQuote(q: Quote): boolean {
  return (
    q.g999 > 0 &&
    q.g916 > 0 &&
    q.g750 > 0 &&
    q.s999 > 0 &&
    q.g999 >= q.g916 &&
    q.g916 >= q.g750
  );
}

function samePrices(a: Quote | undefined, b: Quote): boolean {
  return (
    !!a &&
    a.g999 === b.g999 &&
    a.g916 === b.g916 &&
    a.g750 === b.g750 &&
    a.s999 === b.s999
  );
}

function parseChartHistory(
  $: cheerio.CheerioAPI,
  byKey: Map<string, Quote>,
  nowMs: number,
) {
  const goldRaw = $("#HdnGold").val();
  const silverRaw = $("#HdnSilver").val();
  if (typeof goldRaw !== "string" || typeof silverRaw !== "string") return;
  if (!goldRaw.trim() || !silverRaw.trim()) return;

  let goldJson: {
    labels?: unknown[];
    purity999?: unknown[];
    purity916?: unknown[];
  };
  let silverJson: { labels?: unknown[]; silverRate?: unknown[] };
  try {
    goldJson = JSON.parse(goldRaw);
    silverJson = JSON.parse(silverRaw);
  } catch {
    return;
  }

  if (
    !Array.isArray(goldJson.labels) ||
    !Array.isArray(goldJson.purity999) ||
    !Array.isArray(goldJson.purity916) ||
    !Array.isArray(silverJson.labels) ||
    !Array.isArray(silverJson.silverRate)
  ) {
    return;
  }

  const silverByDate = new Map<string, number>();
  for (let i = 0; i < silverJson.labels.length; i++) {
    const label = silverJson.labels[i];
    if (typeof label !== "string") continue;
    const tradeDay = parseDateDDMMYYYY(label);
    const s999 = parsePositiveInt(silverJson.silverRate[i]);
    if (tradeDay && s999) silverByDate.set(tradeDay, s999);
  }

  for (let i = 0; i < goldJson.labels.length; i++) {
    const label = goldJson.labels[i];
    if (typeof label !== "string") continue;
    const tradeDay = parseDateDDMMYYYY(label);
    if (!tradeDay) continue;

    const g999 = parsePositiveInt(goldJson.purity999[i]);
    const g916 = parsePositiveInt(goldJson.purity916[i]);
    const s999 = silverByDate.get(tradeDay);
    if (!g999 || !g916 || !s999) continue;

    const g750 = Math.round(g999 * 0.75);
    const at = sessionTimestamp(tradeDay, "PM");
    if (Date.parse(at) > nowMs) continue;

    const quote: Quote = { at, session: "PM", g999, g916, g750, s999 };
    if (isValidQuote(quote)) {
      byKey.set(`${tradeDay}:PM`, quote);
    }
  }
}

function parseSessionTable(
  $: cheerio.CheerioAPI,
  tabSelector: string,
  session: "AM" | "PM",
  byKey: Map<string, Quote>,
  nowMs: number,
): Quote | undefined {
  let latest: Quote | undefined;
  let latestDay = "";

  $(`${tabSelector} table tbody tr`).each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 7) return;

    const tradeDay = parseDateDDMMYYYY($(cells[0]).text());
    if (!tradeDay) return;

    const g999 = parsePositiveInt($(cells[1]).text());
    const g916 = parsePositiveInt($(cells[3]).text());
    const g750 = parsePositiveInt($(cells[4]).text());
    const s999 = parsePositiveInt($(cells[6]).text());
    if (!g999 || !g916 || !g750 || !s999) return;

    const at = sessionTimestamp(tradeDay, session);
    if (Date.parse(at) > nowMs) return;

    const quote: Quote = { at, session, g999, g916, g750, s999 };
    if (!isValidQuote(quote)) return;

    byKey.set(`${tradeDay}:${session}`, quote);
    if (tradeDay > latestDay) {
      latestDay = tradeDay;
      latest = quote;
    }
  });

  return latest;
}

function parseLiveSession(
  $: cheerio.CheerioAPI,
  session: "AM" | "PM",
  byKey: Map<string, Quote>,
  latestTableRow: Quote | undefined,
  nowMs: number,
) {
  const istDayOfWeek = new Date(nowMs + 19800000).getUTCDay();
  if (istDayOfWeek === 0 || istDayOfWeek === 6) return;

  const todayDay = day(new Date(nowMs));
  if (byKey.has(`${todayDay}:${session}`)) return;

  const g999 = parsePositiveInt($(`#lblGold999_${session}`).text());
  const g916 = parsePositiveInt($(`#lblGold916_${session}`).text());
  const g750 = parsePositiveInt($(`#lblGold750_${session}`).text());
  const s999 = parsePositiveInt($(`#lblSilver999_${session}`).text());
  if (!g999 || !g916 || !g750 || !s999) return;

  const at = sessionTimestamp(todayDay, session);
  if (Date.parse(at) > nowMs) return;

  const quote: Quote = { at, session, g999, g916, g750, s999 };
  if (!isValidQuote(quote)) return;

  // Avoid stamping stale previous-session labels onto today on exchange holidays.
  if (samePrices(latestTableRow, quote)) return;

  byKey.set(`${todayDay}:${session}`, quote);
}

/**
 * Parses IBJA HTML (chart history, AM/PM tables, and today's live session labels)
 * into ascending Quote observations normalized to the API.md schema.
 */
export function parseIbjaHtml(html: string, now = new Date()): Quote[] {
  const $ = cheerio.load(html);
  const nowMs = now.getTime();
  const byKey = new Map<string, Quote>();

  parseChartHistory($, byKey, nowMs);
  const latestAm = parseSessionTable($, "#tab-am", "AM", byKey, nowMs);
  const latestPm = parseSessionTable($, "#tab-pm", "PM", byKey, nowMs);

  parseLiveSession($, "AM", byKey, latestAm, nowMs);
  parseLiveSession($, "PM", byKey, latestPm, nowMs);

  return Array.from(byKey.values()).sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at),
  );
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Filters IBJA quotes inclusively by Asia/Kolkata trade dates (`from`..`to`)
 * and caps the returned batch size while preserving ascending order.
 */
export function filterIbjaRange(
  rows: Quote[],
  from?: string | null,
  to?: string | null,
  limit = 5000,
): Quote[] {
  const filtered = rows.filter((row) => {
    const tradeDay = day(new Date(row.at));
    if (from && tradeDay < from) return false;
    if (to && tradeDay > to) return false;
    return true;
  });
  return filtered.length > limit ? filtered.slice(-limit) : filtered;
}

export async function fetchIbjaFeed(options?: {
  url?: string;
  timeoutMs?: number;
  now?: Date;
}): Promise<Quote[]> {
  const target = new URL(
    options?.url || process.env.IBJA_SOURCE_URL || DEFAULT_IBJA_URL,
  );
  const isLoopback =
    target.protocol === "http:" &&
    (target.hostname === "localhost" || target.hostname === "127.0.0.1");
  if (target.protocol !== "https:" && !isLoopback) {
    throw Error("Invalid IBJA source URL");
  }

  const res = await fetch(target, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "BullionDesk/1.0",
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(options?.timeoutMs ?? 8500),
  });
  if (!res.ok) throw Error(`IBJA upstream status ${res.status}`);

  const rows = parseIbjaHtml(await res.text(), options?.now ?? new Date());
  if (!rows.length) throw Error("No valid IBJA observations found");
  return rows;
}

let cachedRows: Quote[] | null = null;
let cachedAt = 0;
let inflight: Promise<Quote[]> | null = null;

export function resetIbjaCacheForTests() {
  cachedRows = null;
  cachedAt = 0;
  inflight = null;
}

/**
 * Returns cached live IBJA observations (5-minute TTL) with in-flight deduplication
 * and stale fallback if an upstream refresh fails after a prior success.
 */
export async function getCachedIbjaQuotes(
  ttlMs = CACHE_TTL_MS,
): Promise<Quote[]> {
  const now = Date.now();
  if (cachedRows && now - cachedAt < ttlMs) {
    return cachedRows;
  }

  if (!inflight) {
    inflight = fetchIbjaFeed()
      .then((rows) => {
        cachedRows = rows;
        cachedAt = Date.now();
        return rows;
      })
      .catch((err) => {
        if (cachedRows?.length) return cachedRows;
        throw err;
      })
      .finally(() => {
        inflight = null;
      });
  }

  return inflight;
}
