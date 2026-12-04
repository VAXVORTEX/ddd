import { readFileSync } from 'node:fs';
import { PostgresDatabase } from './PostgresDatabase';

export class SqlMigration {
  public static async apply(database: PostgresDatabase, filePath: string): Promise<void> {
    const sql = readFileSync(filePath, 'utf8');
    await database.query(sql);
  }
}
