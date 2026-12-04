import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { IWorkQueueReadModelStore } from '../../../Application/ReadModels/IWorkQueueReadModelStore';
import { MaintenanceWorkQueueReadModel } from '../../../Application/ReadModels/MaintenanceWorkQueueReadModel';

export type WorkQueueRow = {
  work_order_id: string;
  revision: number;
  status: string;
  technician_id: string;
  summary: string;
  updated_at_utc: Date;
};

const COLUMNS = 'work_order_id, revision, status, technician_id, summary, updated_at_utc';

function toModel(row: WorkQueueRow): MaintenanceWorkQueueReadModel {
  return {
    workOrderId: row.work_order_id,
    revision: row.revision,
    status: row.status,
    technicianId: row.technician_id,
    summary: row.summary,
    updatedAtUtc: new Date(row.updated_at_utc).toISOString(),
  };
}

export class PostgresWorkQueueReadModelStore implements IWorkQueueReadModelStore {
  public constructor(private readonly database: PostgresDatabase) {}

  public async load(workOrderId: string): Promise<MaintenanceWorkQueueReadModel | null> {
    const result = await this.database.query<WorkQueueRow>(
      `SELECT ${COLUMNS} FROM maintenance_work_queue_read_model WHERE work_order_id = $1`,
      [workOrderId.toLowerCase()]
    );
    return result.rows[0] ? toModel(result.rows[0]) : null;
  }

  public async save(model: MaintenanceWorkQueueReadModel): Promise<void> {
    await this.database.query(
      `INSERT INTO maintenance_work_queue_read_model (${COLUMNS})
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (work_order_id) DO UPDATE SET
         revision = EXCLUDED.revision,
         status = EXCLUDED.status,
         technician_id = EXCLUDED.technician_id,
         summary = EXCLUDED.summary,
         updated_at_utc = EXCLUDED.updated_at_utc`,
      [
        model.workOrderId.toLowerCase(),
        model.revision,
        model.status,
        model.technicianId.toLowerCase(),
        model.summary,
        model.updatedAtUtc,
      ]
    );
  }

  public async findAll(): Promise<MaintenanceWorkQueueReadModel[]> {
    const result = await this.database.query<WorkQueueRow>(
      `SELECT ${COLUMNS} FROM maintenance_work_queue_read_model ORDER BY updated_at_utc DESC, work_order_id`
    );
    return result.rows.map(toModel);
  }

  public async replaceAll(models: readonly MaintenanceWorkQueueReadModel[]): Promise<void> {
    await this.database.withTransaction(async (client) => {
      await client.query('LOCK TABLE maintenance_work_queue_read_model IN ACCESS EXCLUSIVE MODE');
      await client.query('DROP TABLE IF EXISTS maintenance_work_queue_read_model__rebuild');
      await client.query(
        'CREATE TABLE maintenance_work_queue_read_model__rebuild (LIKE maintenance_work_queue_read_model INCLUDING ALL)'
      );

      for (const model of models) {
        await client.query(
          `INSERT INTO maintenance_work_queue_read_model__rebuild (${COLUMNS})
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            model.workOrderId.toLowerCase(),
            model.revision,
            model.status,
            model.technicianId.toLowerCase(),
            model.summary,
            model.updatedAtUtc,
          ]
        );
      }

      await client.query('DROP TABLE maintenance_work_queue_read_model');
      await client.query(
        'ALTER TABLE maintenance_work_queue_read_model__rebuild RENAME TO maintenance_work_queue_read_model'
      );
    });
  }
}
