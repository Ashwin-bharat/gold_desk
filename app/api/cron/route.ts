import { z } from "zod";
import { db } from "../../../lib/db";
import { fetchIbjaFeed, filterIbjaRange } from "../../../lib/ibja";
import { day } from "../../../lib/prices";

export const maxDuration = 60;

const price = z.number().int().positive().max(2147483647);
const schema = z.object({
  source: z.literal("IBJA"),
  market: z.literal("physical"),
  currency: z.literal("INR"),
  rows: z
    .array(
      z
        .object({
          at: z.iso
            .datetime({ offset: true })
            .refine((s) => Date.parse(s) <= Date.now()),
          session: z.enum(["AM", "PM"]),
          g999: price,
          g916: price,
          g750: price,
          s999: price,
        })
        .refine((r) => r.g999 >= r.g916 && r.g916 >= r.g750),
    )
    .max(5000),
});

function isAllowedFeedUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const isLoopback =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    return parsed.protocol === "https:" || isLoopback;
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  const { CRON_SECRET, FEED_URL, FEED_KEY, DATA_MODE, DATABASE_URL } =
    process.env;
  if (
    !CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + CRON_SECRET
  ) {
    return new Response(null, { status: 401 });
  }
  if (DATA_MODE !== "live" || !DATABASE_URL) {
    return new Response(null, { status: 503 });
  }
  if (FEED_URL && (!FEED_KEY || !isAllowedFeedUrl(FEED_URL))) {
    return new Response(null, { status: 503 });
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const sql = db();
      const [last] =
        await sql`select max(at) as stamp from public.bullion where demo=false`;
      const from = day(
        new Date(
          last?.stamp
            ? new Date(last.stamp).getTime() - 14 * 86400000
            : Date.now() - 1860 * 86400000,
        ),
      );
      const to = day(new Date());

      let payload: unknown;
      if (FEED_URL) {
        const url = new URL(FEED_URL);
        url.searchParams.set("from", from);
        url.searchParams.set("to", to);
        const res = await fetch(url, {
          headers: { Authorization: "Bearer " + FEED_KEY },
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(8500),
        });
        if (!res.ok) throw Error();
        payload = await res.json();
      } else {
        const rows = filterIbjaRange(await fetchIbjaFeed(), from, to, 5000);
        payload = {
          source: "IBJA",
          market: "physical",
          currency: "INR",
          rows,
        };
      }

      const { rows } = schema.parse(payload);
      const unique = Array.from(
        new Map(rows.map((r) => [day(new Date(r.at)) + r.session, r])).values(),
      );
      if (unique.length) {
        await sql`insert into public.bullion ${sql(unique)} on conflict(demo,trade_day,session) do update set at=excluded.at,g999=excluded.g999,g916=excluded.g916,g750=excluded.g750,s999=excluded.s999`;
      }
      return Response.json({ received: unique.length });
    } catch {
      if (attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * 2 ** attempt),
        );
      }
    }
  }
  return Response.json({ error: "Collection failed" }, { status: 502 });
}
