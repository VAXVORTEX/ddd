import { MaintenanceWorkQueueImage } from '../../../../Contracts/MaintenanceWorkQueueImage';
import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { IProjectionRebuildSource } from '../../../Application/ReadModels/IProjectionRebuildSource';

type RebuildRow = {
  work_order_id: string;
  revision: number;
  state_code: string;
  technician_id: string;
  summary: string;
  reported_at_utc: Date;
};

export class PostgresProjectionRebuildSource implements IProjectionRebuildSource {
  public constructor(private readonly database: PostgresDatabase) {}

  public async loadAllImages(): Promise<MaintenanceWorkQueueImage[]> {
    const result = await this.database.query<RebuildRow>(
      `SELECT DISTINCT ON (work_order_id)
         work_order_id, revision, state_code, technician_id, summary, reported_at_utc
       FROM maintenance_work_reports
       ORDER BY work_order_id, revision DESC`
    );

    return result.rows.map((row) => ({
      WorkOrderId: row.work_order_id,
      Revision: row.revision,
      Status: row.state_code,
      TechnicianId: row.technician_id,
      Summary: row.summary,
      UpdatedAtUtc: new Date(row.reported_at_utc).toISOString(),
    }));
  }
}
