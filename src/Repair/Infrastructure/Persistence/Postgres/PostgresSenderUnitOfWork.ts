import { PoolClient } from 'pg';
import { PostgresDatabase } from '../../../../Infrastructure/Persistence/Postgres/PostgresDatabase';
import { WorkReportedV1Message } from '../../../../Contracts/WorkReportedV1Message';
import { ISenderUnitOfWork } from '../../../Application/Ports/ISenderUnitOfWork';
import { OutboxRecord } from '../../../Application/Ports/OutboxRecord';
import { WorkOrderSenderStatus } from '../../../Application/Ports/WorkOrderSenderStatus';

type OutboxRow = {
  message_id: string;
  message_json: unknown;
  sent: boolean;
};

type StatusRow = { state_code: string };

function toOutbox(row: OutboxRow): OutboxRecord {
  return {
    MessageId: row.message_id,
    Json: typeof row.message_json === 'string' ? row.message_json : JSON.stringify(row.message_json),
    Sent: row.sent,
  };
}

export class PostgresSenderUnitOfWork implements ISenderUnitOfWork {
  public constructor(
    private readonly database: PostgresDatabase,
    private readonly failBeforeCommit = false
  ) {}

  public async findStatus(workOrderId: string): Promise<WorkOrderSenderStatus | null> {
    const result = await this.database.query<StatusRow>(
      'SELECT state_code FROM repair_work_orders WHERE work_order_id = $1',
      [workOrderId.toLowerCase()]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return row.state_code === 'REPORTED' ? WorkOrderSenderStatus.Reported : WorkOrderSenderStatus.InProgress;
  }

  public async findOutbox(messageId: string): Promise<OutboxRecord | null> {
    const result = await this.database.query<OutboxRow>(
      'SELECT message_id, message_json, sent FROM outbox_messages WHERE message_id = $1',
      [messageId.toLowerCase()]
    );
    return result.rows[0] ? toOutbox(result.rows[0]) : null;
  }

  public async findPending(): Promise<OutboxRecord | null> {
    const result = await this.database.query<OutboxRow>(
      'SELECT message_id, message_json, sent FROM outbox_messages WHERE sent = false ORDER BY created_at_utc, message_id LIMIT 1'
    );
    return result.rows[0] ? toOutbox(result.rows[0]) : null;
  }

  public async commitReported(message: WorkReportedV1Message, outbox: OutboxRecord): Promise<void> {
    await this.database.withTransaction(async (client: PoolClient) => {
      await client.query(
        `INSERT INTO repair_work_orders
           (work_order_id, revision, state_code, technician_id, summary, updated_at_utc)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (work_order_id) DO UPDATE SET
           revision = EXCLUDED.revision,
           state_code = EXCLUDED.state_code,
           technician_id = EXCLUDED.technician_id,
           summary = EXCLUDED.summary,
           updated_at_utc = EXCLUDED.updated_at_utc`,
        [
          message.WorkOrderId.toLowerCase(),
          message.Revision,
          message.StateCode,
          message.TechnicianId.toLowerCase(),
          message.Summary,
          message.ReportedAtUtc,
        ]
      );

      await client.query(
        `INSERT INTO outbox_messages (message_id, message_json, sent)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (message_id) DO UPDATE SET message_json = EXCLUDED.message_json, sent = EXCLUDED.sent`,
        [outbox.MessageId.toLowerCase(), outbox.Json, outbox.Sent]
      );

      if (this.failBeforeCommit) {
        throw new Error('Збій перед фіксацією транзакції PostgreSQL (Repair Outbox).');
      }
    });
  }

  public async markSent(messageId: string): Promise<void> {
    const result = await this.database.query(
      'UPDATE outbox_messages SET sent = true WHERE message_id = $1',
      [messageId.toLowerCase()]
    );
    if (result.rowCount === 0) {
      throw new Error('Запис Outbox відсутній.');
    }
  }
}