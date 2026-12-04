import { startPrismaDevServer } from "@prisma/dev";

async function main() {
  console.log("[TimeFlow DB] Starting local stateful Prisma Postgres server...");

  const server = await startPrismaDevServer({
    databasePort: 5432,
    shadowDatabasePort: 5433,
    name: "timeflow_studio",
    persistenceMode: "stateful",
  });

  console.log("[TimeFlow DB] PostgreSQL server running!");
  console.log(`[TimeFlow DB] Connection URL: ${server.database.connectionString}`);

  const shutdown = async () => {
    console.log("\n[TimeFlow DB] Stopping local Prisma Postgres server...");
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[TimeFlow DB] Failed to start local Postgres:", err);
  process.exit(1);
});
