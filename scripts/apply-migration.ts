import { fileURLToPath } from 'node:url';
import { resolveDatabaseUrl } from '../src/Infrastructure/Config/DatabaseUrl';
import { PostgresDatabase } from '../src/Infrastructure/Persistence/Postgres/PostgresDatabase';
import { SqlMigration } from '../src/Infrastructure/Persistence/Postgres/SqlMigration';

const migration = fileURLToPath(
  new URL('../db/migrations/001_init_cqrs_and_delivery.sql', import.meta.url)
);
const database = new PostgresDatabase({ connectionString: resolveDatabaseUrl() });

async function main(): Promise<void> {
  await SqlMigration.apply(database, migration);
  const tables = await database.query<{ table_name: string }>(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() ORDER BY table_name'
  );
  console.log('Міграцію застосовано. Таблиці:');
  for (const row of tables.rows) {
    console.log('  - ' + row.table_name);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => database.close());
