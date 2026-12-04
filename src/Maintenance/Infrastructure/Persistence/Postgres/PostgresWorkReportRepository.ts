import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { IWorkReportRepository } from '../../../Application/Ports/IWorkReportRepository';
import { WorkReport } from '../../../Domain/Entities/WorkReport';
import { MessageId } from '../../../Domain/ValueObjects/MessageId';
import { WorkOrderId } from '../../../Domain/ValueObjects/WorkOrderId';
import { WorkOrderRevision } from '../../../Domain/ValueObjects/WorkOrderRevision';
import { MaintenanceReportRow, REPORT_COLUMNS, mapReportRow } from './MaintenanceReportRow';

export class PostgresWorkReportRepository implements IWorkReportRepository {
  public constructor(private readonly database: PostgresDatabase) {}

  public async findByMessageId(messageId: MessageId): Promise<WorkReport | null> {
    const result = await this.database.query<MaintenanceReportRow>(
      `SELECT ${REPORT_COLUMNS} FROM maintenance_work_reports WHERE message_id = $1`,
      [messageId.value.toLowerCase()]
    );
    return result.rows[0] ? mapReportRow(result.rows[0]) : null;
  }

  public async findLastRevision(workOrderId: WorkOrderId): Promise<WorkOrderRevision | null> {
    const result = await this.database.query<{ revision: number | null }>(
      'SELECT MAX(revision)::int AS revision FROM maintenance_work_reports WHERE work_order_id = $1',
      [workOrderId.value.toLowerCase()]
    );
    const value = result.rows[0]?.revision ?? null;
    return value === null ? null : WorkOrderRevision.create(value);
  }

  public async save(report: WorkReport): Promise<void> {
    await this.database.query(
      `INSERT INTO maintenance_work_reports (${REPORT_COLUMNS})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (message_id) DO NOTHING`,
      [
        report.messageId.value.toLowerCase(),
        report.correlationId.value.toLowerCase(),
        report.repairRequestId.value.toLowerCase(),
        report.workOrderId.value.toLowerCase(),
        report.reportId.value.toLowerCase(),
        report.technicianId.value.toLowerCase(),
        report.revision.value,
        report.contractVersion.value,
        report.stateCode,
        report.summary.value,
        report.times.occurredAt.toISOString(),
        report.times.reportedAt.toISOString(),
        report.registeredAt.toISOString(),
      ]
    );
  }
}
