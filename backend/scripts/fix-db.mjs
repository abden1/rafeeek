import pg from "pg";

const client = new pg.Client({ host: "localhost", port: 5433, user: "postgres", password: "postgres", database: "postgres" });

async function main() {
  await client.connect();
  await client.query("DROP DATABASE IF EXISTS rafeek WITH (FORCE)");
  await client.query("CREATE DATABASE rafeek ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'");
  console.log("RECREATED_UTF8 rafeek");
  await client.end();
}

main().catch((e) => { console.error("FIX_FAILED", e); process.exit(1); });