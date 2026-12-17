import { db } from "../../../lib/db";
import { demo } from "../../../lib/demo";
import { getCachedIbjaQuotes } from "../../../lib/ibja";
import { Quote } from "../../../lib/prices";

export async function GET() {
  try {
    const sample = process.env.DATA_MODE === "demo";
    let rows: Quote[];
    if (sample) {
      rows = demo();
    } else if (process.env.DATABASE_URL) {
      const result =
        await db()`select at,session,g999,g916,g750,s999 from public.bullion where demo=false and at<=now() order by at`;
      rows = result.map((r) => ({
        at: r.at instanceof Date ? r.at.toISOString() : String(r.at),
        session: r.session as "AM" | "PM",
        g999: Number(r.g999),
        g916: Number(r.g916),
        g750: Number(r.g750),
        s999: Number(r.s999),
      }));
    } else {
      rows = await getCachedIbjaQuotes();
    }

    if (!rows.length) throw Error();
    return Response.json(
      { demo: sample, rows },
      {
        headers: {
          "Cache-Control":
            "public, max-age=30, s-maxage=120, stale-while-revalidate=60",
        },
      },
    );
  } catch {
    return Response.json(
      { error: "Benchmark history unavailable" },
      { status: 503 },
    );
  }
}
