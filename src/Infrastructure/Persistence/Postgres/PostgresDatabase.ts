import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

export interface PostgresConfig {
  readonly connectionString: string;

  readonly schema?: string;
  readonly max?: number;
}

export class PostgresDatabase {
  private readonly pool: Pool;

  public constructor(config: PostgresConfig) {
    if (config.schema !== undefined && !/^[a-z_][a-z0-9_]*$/i.test(config.schema)) {
      throw new Error('Некоректна назва схеми PostgreSQL.');
    }

    this.pool = new Pool({
      connectionString: config.connectionString,
      max: config.max ?? 5,
      application_name: 'ddd-lab7',
      ...(config.schema ? { options: `-c search_path=${config.schema}` } : {}),
    });
  }

  public async query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params as never[]);
  }

  public async withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
      }
      throw error;
    } finally {
      client.release();
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }

  public static async ensureSchema(connectionString: string, schema: string): Promise<void> {
    if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) {
      throw new Error('Некоректна назва схеми PostgreSQL.');
    }
    const pool = new Pool({ connectionString, application_name: 'ddd-lab7-bootstrap', max: 1 });
    try {
      await pool.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
    } finally {
      await pool.end();
    }
  }

  public static async dropSchema(connectionString: string, schema: string): Promise<void> {
    if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) {
      throw new Error('Некоректна назва схеми PostgreSQL.');
    }
    const pool = new Pool({ connectionString, application_name: 'ddd-lab7-bootstrap', max: 1 });
    try {
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      await pool.end();
    }
  }
}
