import { PoolClient } from 'pg';
import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { IInboxUnitOfWork } from '../../../Application/Ports/IInboxUnitOfWork';
import { InboxRecord } from '../../../Application/Ports/InboxRecord';
import { WorkReport } from '../../../Domain/Entities/WorkReport';
import { MessageId } from '../../../Domain/ValueObjects/MessageId';
import { WorkOrderId } from '../../../Domain/ValueObjects/WorkOrderId';
import { WorkOrderRevision } from '../../../Domain/ValueObjects/WorkOrderRevision';
import { MaintenanceReportRow, REPORT_COLUMNS, mapReportRow } from './MaintenanceReportRow';

export type InboxRecordRow = {
  message_id: string;
  canonical: string;
  work_order_id: string;
  revision: number;
};

export class PostgresInboxUnitOfWork implements IInboxUnitOfWork {
  public constructor(
    private readonly database: PostgresDatabase,
    private readonly failBeforeCommit = false
  ) {}

  public async findByMessageId(messageId: MessageId): Promise<WorkReport | null> {
    const result = await this.database.query<MaintenanceReportRow>(
      `SELECT ${REPORT_COLUMNS} FROM maintenance_work_reports WHERE message_id = $1`,
      [messageId.value.toLowerCase()]
    );
    return result.rows[0] ? mapReportRow(result.rows[0]) : null;
  }

  public async findInbox(messageId: MessageId): Promise<InboxRecord | null> {
    const result = await this.database.query<InboxRecordRow>(
      'SELECT message_id, canonical, work_order_id, revision FROM inbox_messages WHERE message_id = $1',
      [messageId.value.toLowerCase()]
    );
    const row = result.rows[0];
    return row
      ? {
          messageId: row.message_id,
          canonical: row.canonical,
          workOrderId: row.work_order_id,
          revision: row.revision,
        }
      : null;
  }

  public async findLastRevision(workOrderId: WorkOrderId): Promise<WorkOrderRevision | null> {
    const result = await this.database.query<{ revision: number | null }>(
      'SELECT MAX(revision)::int AS revision FROM maintenance_work_reports WHERE work_order_id = $1',
      [workOrderId.value.toLowerCase()]
    );
    const value = result.rows[0]?.revision ?? null;
    return value === null ? null : WorkOrderRevision.create(value);
  }

  public async commit(report: WorkReport, inboxRecord: InboxRecord): Promise<void> {
    await this.database.withTransaction(async (client: PoolClient) => {
      await client.query(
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

      await client.query(
        `INSERT INTO inbox_messages (message_id, canonical, work_order_id, revision)
         VALUES ($1, $2, $3, $4) ON CONFLICT (message_id) DO NOTHING`,
        [
          inboxRecord.messageId.toLowerCase(),
          inboxRecord.canonical,
          inboxRecord.workOrderId.toLowerCase(),
          inboxRecord.revision,
        ]
      );

      if (this.failBeforeCommit) {
        throw new Error('Збій перед фіксацією транзакції PostgreSQL (Maintenance Inbox).');
      }
    });
  }
}
