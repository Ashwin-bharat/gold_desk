
import {
  fetchIbjaFeed,
  filterIbjaRange,
  isValidIsoDate,
} from "../../../lib/ibja";

export const maxDuration = 30;

export async function GET(req: Request) {
  const feedKey = process.env.FEED_KEY;
  if (!feedKey) {
    return new Response(null, { status: 503 });
  }
  if (req.headers.get("authorization") !== "Bearer " + feedKey) {
    return new Response(null, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if ((from && !isValidIsoDate(from)) || (to && !isValidIsoDate(to))) {
    return Response.json({ error: "Invalid date range" }, { status: 400 });
  }
  if (from && to && from > to) {
    return Response.json({ error: "Invalid date range" }, { status: 400 });
  }

  try {
    const allRows = await fetchIbjaFeed();
    const rows = filterIbjaRange(allRows, from, to, 5000);
    return Response.json(
      {
        source: "IBJA",
        market: "physical",
        currency: "INR",
        rows,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { error: "Upstream feed unavailable" },
      { status: 502 },
    );
  }
}
