import postgres from "postgres";
let sql: ReturnType<typeof postgres> | undefined;
export function db() {
  if (!process.env.DATABASE_URL) throw Error("Missing database");
  return (sql ??= postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 2,
    connect_timeout: 6,
    idle_timeout: 20,
    ssl: {
      rejectUnauthorized: true,
      ...(process.env.DB_CA
        ? { ca: process.env.DB_CA.replaceAll("\\n", "\n") }
        : {}),
    },
  }));
}
