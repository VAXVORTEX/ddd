import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { RepairWorkOrderSnapshot } from '../../../Application/ReadModels/RepairWorkOrderSnapshot';
import { IWorkOrderSnapshotReader } from '../../../Application/Queries/RepairWorkOrderQueries';

type SnapshotRow = {
  work_order_id: string;
  revision: number;
  state_code: string;
  technician_id: string | null;
  summary: string | null;
  updated_at_utc: Date;
};

export class PostgresWorkOrderSnapshotReader implements IWorkOrderSnapshotReader {
  public constructor(private readonly database: PostgresDatabase) {}

  public async findById(workOrderId: string): Promise<RepairWorkOrderSnapshot | null> {
    const result = await this.database.query<SnapshotRow>(
      `SELECT work_order_id, revision, state_code, technician_id, summary, updated_at_utc
       FROM repair_work_orders WHERE work_order_id = $1`,
      [workOrderId.toLowerCase()]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      workOrderId: row.work_order_id,
      revision: row.revision,
      stateCode: row.state_code,
      technicianId: row.technician_id ?? '',
      summary: row.summary ?? '',
      updatedAtUtc: new Date(row.updated_at_utc).toISOString(),
    };
  }
}