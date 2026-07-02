import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "fs";
import { join } from "path";

const dataDir = join(process.cwd(), "pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 5433,
  persistent: true,
});

async function main() {
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    console.log("Initialising Postgres data directory...");
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase("rafeek");
  } catch {
    console.log("Database rafeek already exists");
  }
  console.log("EMBEDDED_PG_READY port=5433 db=rafeek");
}

main().catch((e) => {
  console.error("PG_START_FAILED", e);
  process.exit(1);
});