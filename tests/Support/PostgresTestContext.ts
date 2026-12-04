import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { resolveDatabaseUrl } from '../../src/Infrastructure/Config/DatabaseUrl';
import { PostgresDatabase } from '../../src/Infrastructure/Persistence/Postgres/PostgresDatabase';
import { SqlMigration } from '../../src/Infrastructure/Persistence/Postgres/SqlMigration';

export interface PostgresTestContext {
  readonly connectionString: string;
  readonly schema: string;
  readonly database: PostgresDatabase;
  close(): Promise<void>;
}

const MIGRATION = fileURLToPath(
  new URL('../../db/migrations/001_init_cqrs_and_delivery.sql', import.meta.url)
);

export async function pingPostgres(connectionString: string): Promise<boolean> {
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 3000 });
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await pool.end();
  }
}

export async function createPostgresTestContext(): Promise<PostgresTestContext> {
  const connectionString = resolveDatabaseUrl();
  const schema = 'lab7_test_' + randomUUID().replace(/-/g, '').slice(0, 16);

  await PostgresDatabase.ensureSchema(connectionString, schema);
  const database = new PostgresDatabase({ connectionString, schema });
  await SqlMigration.apply(database, MIGRATION);

  return {
    connectionString,
    schema,
    database,
    async close() {
      await database.close();
      await PostgresDatabase.dropSchema(connectionString, schema);
    },
  };
}