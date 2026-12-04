import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from '../../src/Infrastructure/Config/DatabaseUrl';
import { PostgresDatabase } from '../../src/Infrastructure/Persistence/Postgres/PostgresDatabase';
import { WorkReportedV1Message } from '../../src/Contracts/WorkReportedV1Message';
import { MaintenanceWorkQueueImage } from '../../src/Contracts/MaintenanceWorkQueueImage';
import { WorkReportedV1Contract } from '../../src/Maintenance/ACL/WorkReportedV1Contract';
import { WorkReportedTranslator } from '../../src/Maintenance/ACL/WorkReportedTranslator';
import { WorkReportedV1Canonicalizer } from '../../src/Maintenance/ACL/WorkReportedV1Canonicalizer';
import { DeliverWorkReportedService } from '../../src/Maintenance/Application/Services/DeliverWorkReportedService';
import { MaintenanceWorkQueueImageCanonicalizer } from '../../src/Maintenance/Application/ReadModels/MaintenanceWorkQueueImageCanonicalizer';
import { WorkQueueProjector } from '../../src/Maintenance/Application/ReadModels/WorkQueueProjector';
import { MaintenanceWorkQueueQueries } from '../../src/Maintenance/Application/Queries/MaintenanceWorkQueueQueries';
import { RebuildWorkQueueProjectionService } from '../../src/Maintenance/Application/Services/RebuildWorkQueueProjectionService';
import { PostgresInboxUnitOfWork } from '../../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresInboxUnitOfWork';
import { PostgresWorkQueueReadModelStore } from '../../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresWorkQueueReadModelStore';
import { PostgresProjectionRebuildSource } from '../../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresProjectionRebuildSource';
import { PostgresSenderUnitOfWork } from '../../src/Repair/Infrastructure/Persistence/Postgres/PostgresSenderUnitOfWork';
import { WorkReportedV1Builder } from '../../src/Repair/Integration/WorkReportedV1Builder';
import { FixedClock } from '../Support/FixedClock';
import {
  PostgresTestContext,
  createPostgresTestContext,
  pingPostgres,
} from '../Support/PostgresTestContext';

const CHECK_TIME = new Date('2026-10-01T10:00:00Z');
const TECHNICIAN = '44444444-4444-4444-4444-444444444444';

function messageFor(workOrderId: string, revision: number, summary: string): WorkReportedV1Message {
  const correlationId = randomUUID();
  return WorkReportedV1Builder.create({
    MessageId: randomUUID(),
    CorrelationId: correlationId,
    RepairRequestId: correlationId,
    WorkOrderId: workOrderId,
    ReportId: randomUUID(),
    TechnicianId: TECHNICIAN,
    Revision: revision,
    Summary: summary,
  });
}

function imageOf(message: WorkReportedV1Message): MaintenanceWorkQueueImage {
  return {
    WorkOrderId: message.WorkOrderId,
    Revision: message.Revision,
    Status: message.StateCode,
    TechnicianId: message.TechnicianId,
    Summary: message.Summary,
    UpdatedAtUtc: message.ReportedAtUtc,
  };
}

const available = await pingPostgres(resolveDatabaseUrl());
if (!available) {
  console.warn('PostgreSQL недоступний: інтеграційні тести ЛР № 7 пропущено. Задайте DATABASE_URL.');
}
const describePg = available ? describe : describe.skip;

describePg('PostgresCqrs (реальний PostgreSQL)', () => {
  let ctx!: PostgresTestContext;
  let store!: PostgresWorkQueueReadModelStore;
  let projector!: WorkQueueProjector;
  let queries!: MaintenanceWorkQueueQueries;

  const deliver = async (message: WorkReportedV1Message) => {
    const sender = new PostgresSenderUnitOfWork(ctx.database);
    await sender.commitReported(message, {
      MessageId: message.MessageId,
      Json: JSON.stringify(message),
      Sent: false,
    });
    const service = new DeliverWorkReportedService(
      new WorkReportedV1Contract(),
      new WorkReportedTranslator(),
      new WorkReportedV1Canonicalizer(),
      new PostgresInboxUnitOfWork(ctx.database),
      new FixedClock(CHECK_TIME)
    );
    return service.handle(message);
  };

  beforeAll(async () => {
    ctx = await createPostgresTestContext();
    store = new PostgresWorkQueueReadModelStore(ctx.database);
    projector = new WorkQueueProjector(store, new MaintenanceWorkQueueImageCanonicalizer());
    queries = new MaintenanceWorkQueueQueries(store);
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await ctx.database.query(
      'TRUNCATE repair_work_orders, outbox_messages, maintenance_work_reports, inbox_messages, maintenance_work_queue_read_model'
    );
  });

  it('5. Rebuild повністю відновлює Read Model з первинних таблиць PostgreSQL', async () => {
    const orderA = randomUUID();
    const orderB = randomUUID();
    const first = messageFor(orderA, 1, 'Відкрито наряд');
    const second = messageFor(orderA, 2, 'Замінено підшипник');
    const other = messageFor(orderB, 1, 'Діагностика завершена');

    for (const message of [first, second, other]) {
      await deliver(message);
      await projector.project(imageOf(message));
    }

    await ctx.database.query(
      "UPDATE maintenance_work_queue_read_model SET status = 'CORRUPTED', summary = 'PURGED'"
    );
    await ctx.database.query('DELETE FROM maintenance_work_queue_read_model WHERE work_order_id = $1', [orderB]);
    await ctx.database.query(
      `INSERT INTO maintenance_work_queue_read_model
         (work_order_id, revision, status, technician_id, summary, updated_at_utc)
       VALUES ($1, 99, 'BOGUS', $2, 'Сміттєвий рядок', now())`,
      [randomUUID(), TECHNICIAN]
    );

    const primaryBefore = await ctx.database.query<{ reports: number; orders: number }>(
      `SELECT (SELECT COUNT(*)::int FROM maintenance_work_reports) AS reports,
              (SELECT COUNT(*)::int FROM repair_work_orders) AS orders`
    );

    const rebuild = new RebuildWorkQueueProjectionService(
      new PostgresProjectionRebuildSource(ctx.database),
      store
    );
    const result = await rebuild.rebuild();

    expect(result.imagesBuilt).toBe(2);
    const rows = await queries.list();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.workOrderId === orderA)?.summary).toBe('Замінено підшипник');
    expect(rows.find((row) => row.workOrderId === orderA)?.revision).toBe(2);
    expect(rows.find((row) => row.workOrderId === orderB)?.status).toBe('REPORTED');
    expect(rows.some((row) => row.status === 'BOGUS' || row.status === 'CORRUPTED')).toBe(false);

    const primaryAfter = await ctx.database.query<{ reports: number; orders: number }>(
      `SELECT (SELECT COUNT(*)::int FROM maintenance_work_reports) AS reports,
              (SELECT COUNT(*)::int FROM repair_work_orders) AS orders`
    );
    expect(primaryAfter.rows[0]).toEqual(primaryBefore.rows[0]);

    const staging = await ctx.database.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'maintenance_work_queue_read_model__rebuild'"
    );
    expect(staging.rows).toHaveLength(0);
  });

  it('6a. Збій усередині транзакції відкочує і стан наряду, і Outbox (ROLLBACK)', async () => {
    const workOrderId = randomUUID();
    const message = messageFor(workOrderId, 2, 'Спроба запису');
    const failing = new PostgresSenderUnitOfWork(ctx.database, true);

    await expect(
      failing.commitReported(message, {
        MessageId: message.MessageId,
        Json: JSON.stringify(message),
        Sent: false,
      })
    ).rejects.toThrowError(/Збій перед фіксацією/);

    expect(await failing.findStatus(workOrderId)).toBeNull();
    expect(await failing.findOutbox(message.MessageId)).toBeNull();
    const counts = await ctx.database.query<{ orders: number; outbox: number }>(
      `SELECT (SELECT COUNT(*)::int FROM repair_work_orders) AS orders,
              (SELECT COUNT(*)::int FROM outbox_messages) AS outbox`
    );
    expect(counts.rows[0]).toEqual({ orders: 0, outbox: 0 });
  });

  it('6b. Дані зберігаються після закриття з’єднання і читаються новим екземпляром', async () => {
    const workOrderId = randomUUID();
    const message = messageFor(workOrderId, 2, 'Перевірка персистентності');

    const firstConnection = new PostgresDatabase({
      connectionString: ctx.connectionString,
      schema: ctx.schema,
    });
    const senderA = new PostgresSenderUnitOfWork(firstConnection);
    await senderA.commitReported(message, {
      MessageId: message.MessageId,
      Json: JSON.stringify(message),
      Sent: false,
    });
    await new PostgresWorkQueueReadModelStore(firstConnection).save({
      workOrderId,
      revision: message.Revision,
      status: message.StateCode,
      technicianId: TECHNICIAN,
      summary: message.Summary,
      updatedAtUtc: message.ReportedAtUtc,
    });
    await firstConnection.close();

    const secondConnection = new PostgresDatabase({
      connectionString: ctx.connectionString,
      schema: ctx.schema,
    });
    try {
      const senderB = new PostgresSenderUnitOfWork(secondConnection);
      expect(await senderB.findStatus(workOrderId)).toBe('Reported');
      const outbox = await senderB.findOutbox(message.MessageId);
      expect(outbox?.Sent).toBe(false);
      expect(JSON.parse(outbox?.Json ?? '{}').WorkOrderId).toBe(workOrderId);

      const storeB = new PostgresWorkQueueReadModelStore(secondConnection);
      const projected = await storeB.load(workOrderId);
      expect(projected?.revision).toBe(2);
      expect(projected?.status).toBe('REPORTED');
      expect(projected?.summary).toBe('Перевірка персистентності');
    } finally {
      await secondConnection.close();
    }
  });
});