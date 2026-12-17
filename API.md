# API

## GET /api/prices

Public JSON with boolean demo and ascending rows in the format below. No query parameters. Browser cache 30 seconds, shared cache 120 seconds with 60 seconds stale-while-revalidate. Empty or inaccessible live history returns 503 with an error string. Restrict access upstream if your license requires it.

## GET /api/cron

Authorization header must contain Bearer followed by CRON_SECRET. Returns {"received":2} for two unique incoming sessions, including updates. 401 means failed authentication, 503 disabled collection or missing feed settings, 502 exhausted retries. The route does not return provider response details.

## Licensed upstream adapter

GET FEED_URL with inclusive from and to query parameters (YYYY-MM-DD in Asia/Kolkata), Authorization Bearer FEED_KEY over HTTPS. This is the application contract, not a claim about a vendor's native API. Supply complete unpaginated results (up to 5,000 rows, initial lookback 1,860 days). Example with synthetic values only

```json
{"source":"IBJA","market":"physical","currency":"INR","rows":[
 {"at":"2025-01-02T12:00:00+05:30","session":"AM","g999":80000,"g916":73280,"g750":60000,"s999":94000}
]}
```

Use ISO 8601 publication timestamps with timezone, distinct per session. Gold 999, 916 and 750 correspond to 24K, 22K and 18K, whole INR per 10 g. Silver 999 is whole INR per kg. All grades must be supplied. Send an empty rows array for no observations. Last duplicate in a batch wins by local date and session. Invalid batches fail validation before writing. Public results serialize timestamps as ISO strings.
