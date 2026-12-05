import { fileURLToPath } from 'node:url';
import { MaintenanceWorkQueueImage } from '../src/Contracts/MaintenanceWorkQueueImage';
import { WorkReportedV1Message } from '../src/Contracts/WorkReportedV1Message';
import { resolveDatabaseUrl } from '../src/Infrastructure/Config/DatabaseUrl';
import { PostgresDatabase } from '../src/Infrastructure/Persistence/Postgres/PostgresDatabase';
import { SqlMigration } from '../src/Infrastructure/Persistence/Postgres/SqlMigration';
import { WorkReportedV1Contract } from '../src/Maintenance/ACL/WorkReportedV1Contract';
import { WorkReportedTranslator } from '../src/Maintenance/ACL/WorkReportedTranslator';
import { WorkReportedV1Canonicalizer } from '../src/Maintenance/ACL/WorkReportedV1Canonicalizer';
import { MaintenanceWorkQueueImageCanonicalizer } from '../src/Maintenance/Application/ReadModels/MaintenanceWorkQueueImageCanonicalizer';
import { WorkQueueProjector } from '../src/Maintenance/Application/ReadModels/WorkQueueProjector';
import { MaintenanceWorkQueueQueries } from '../src/Maintenance/Application/Queries/MaintenanceWorkQueueQueries';
import { DeliverWorkReportedService } from '../src/Maintenance/Application/Services/DeliverWorkReportedService';
import { RebuildWorkQueueProjectionService } from '../src/Maintenance/Application/Services/RebuildWorkQueueProjectionService';
import { PostgresInboxUnitOfWork } from '../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresInboxUnitOfWork';
import { PostgresProjectionRebuildSource } from '../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresProjectionRebuildSource';
import { PostgresWorkQueueReadModelStore } from '../src/Maintenance/Infrastructure/Persistence/Postgres/PostgresWorkQueueReadModelStore';
import { RepeatDeliveryService } from '../src/Repair/Application/Services/RepeatDeliveryService';
import { ReceiverDeliveryClient } from '../src/Repair/Infrastructure/Messaging/Outbox/ReceiverDeliveryClient';
import { PostgresSenderUnitOfWork } from '../src/Repair/Infrastructure/Persistence/Postgres/PostgresSenderUnitOfWork';
import { WorkReportedV1Builder } from '../src/Repair/Integration/WorkReportedV1Builder';
import { FixedClock } from '../tests/Support/FixedClock';

const MIGRATION = fileURLToPath(
  new URL('../db/migrations/001_init_cqrs_and_delivery.sql', import.meta.url)
);
const CHECK_TIME = new Date('2026-10-01T10:00:00Z');
const TECHNICIAN = '7f3a91c4-8b2d-4e19-a640-1c8e5d2f903b';
const ORDER_A = 'c47a9e12-3b84-4f10-9a21-8d4e6f102b31';
const ORDER_B = 'f81d4fae-7dec-41d0-a765-00a0c91e6bf6';

function messageFor(
  workOrderId: string,
  messageId: string,
  reportId: string,
  summary: string
): WorkReportedV1Message {
  return WorkReportedV1Builder.create({
    MessageId: messageId,
    CorrelationId: workOrderId,
    RepairRequestId: workOrderId,
    WorkOrderId: workOrderId,
    ReportId: reportId,
    TechnicianId: TECHNICIAN,
    Revision: 2,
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

async function main(): Promise<void> {
  const database = new PostgresDatabase({ connectionString: resolveDatabaseUrl() });
  try {
    await SqlMigration.apply(database, MIGRATION);
    await database.query(
      'TRUNCATE repair_work_orders, outbox_messages, maintenance_work_reports, inbox_messages, maintenance_work_queue_read_model'
    );

    const sender = new PostgresSenderUnitOfWork(database);
    const store = new PostgresWorkQueueReadModelStore(database);
    const projector = new WorkQueueProjector(store, new MaintenanceWorkQueueImageCanonicalizer());
    const queries = new MaintenanceWorkQueueQueries(store);
    const receiver = new DeliverWorkReportedService(
      new WorkReportedV1Contract(),
      new WorkReportedTranslator(),
      new WorkReportedV1Canonicalizer(),
      new PostgresInboxUnitOfWork(database),
      new FixedClock(CHECK_TIME)
    );
    const repeated = new RepeatDeliveryService(sender, new ReceiverDeliveryClient(receiver));

    const commitReport = async (message: WorkReportedV1Message): Promise<void> => {
      await sender.commitReported(message, {
        MessageId: message.MessageId,
        Json: JSON.stringify(message),
        Sent: false,
      });
    };

    console.log('=== ЛР № 7: CQRS, Read Model, Projection, Rebuild + PostgreSQL ===\n');

    console.log('1) Команда Repair (наряд A): стан + Outbox у одній транзакції.');
    const messageA = messageFor(ORDER_A, 'e29b41a0-5c11-4d88-9b34-7a1f0e2c8d55', '9a1d7c33-4f20-4b91-8e62-3d5c1a9f0b44', 'Замінено підшипник');
    await commitReport(messageA);
    console.log('   повідомлення:', messageA.MessageId, '| Revision:', messageA.Revision);

    console.log('2) Eventual Consistency: команда в БД уже є, Read Model ще порожня.');
    console.log('   до проєкції рядків у Read Model:', (await queries.list()).length);

    console.log('3) RepeatDeliveryService доставляє повідомлення в Inbox Maintenance.');
    const deliveredA = await repeated.deliverPending();
    console.log('   доставлено MessageId:', deliveredA?.MessageId ?? 'немає черги');

    console.log('4) WorkQueueProjector застосовує повний образ.');
    console.log('   результат:', await projector.project(imageOf(messageA)));
    console.log('   Query (диспетчер):', JSON.stringify(await queries.byId(ORDER_A)));

    console.log('5) Ідемпотентний повтор того самого образу.');
    console.log('   результат:', await projector.project(imageOf(messageA)));

    console.log('6) Устаревший образ (Revision 1) ігнорується.');
    console.log('   результат:', await projector.project({ ...imageOf(messageA), Revision: 1, Summary: 'Старий опис' }));

    console.log('7) Конфлікт: той самий Revision з іншим Summary.');
    try {
      await projector.project({ ...imageOf(messageA), Summary: 'Підмінений опис' });
    } catch (error) {
      console.log('   очікувана помилка:', (error as Error).message);
    }

    console.log('8) Друга команда (наряд B) доставлена, але ще не спроєктована.');
    const messageB = messageFor(ORDER_B, 'b54e82f1-6a39-4c72-8d15-2f9a4c6e1b70', 'd18c37a5-9e42-4f61-b308-6e2d9a4c7f12', 'Діагностика завершена');
    await commitReport(messageB);
    const deliveredB = await repeated.deliverPending();
    console.log('   доставлено MessageId:', deliveredB?.MessageId ?? 'немає черги');
    console.log('   у Read Model зараз:', (await queries.list()).map((row) => row.workOrderId));

    console.log('9) Псуємо Read Model і перебудовуємо її з первинних таблиць.');
    await database.query("UPDATE maintenance_work_queue_read_model SET status = 'CORRUPTED', summary = 'ПОШКОДЖЕНО'");
    await database.query(
      `INSERT INTO maintenance_work_queue_read_model
         (work_order_id, revision, status, technician_id, summary, updated_at_utc)
       VALUES ($1, 99, 'BOGUS', $2, 'Сміттєвий рядок', now())`,
      ['3c6b8e47-2f19-4a83-9d07-5e1f8b2c6a94', TECHNICIAN]
    );

    const rebuild = new RebuildWorkQueueProjectionService(new PostgresProjectionRebuildSource(database), store);
    const rebuilt = await rebuild.rebuild();
    console.log('   перебудовано образів:', rebuilt.imagesBuilt);
    console.table(await queries.list());

    console.log('10) Стан первинних таблиць PostgreSQL:');
    console.log('    repair_work_orders:');
    console.table((await database.query('SELECT work_order_id, revision, state_code, summary FROM repair_work_orders ORDER BY work_order_id')).rows);
    console.log('    outbox_messages:');
    console.table((await database.query('SELECT message_id, sent FROM outbox_messages ORDER BY message_id')).rows);
    console.log('    maintenance_work_reports:');
    console.table((await database.query('SELECT work_order_id, revision, state_code, summary FROM maintenance_work_reports ORDER BY work_order_id, revision')).rows);
    console.log('    inbox_messages:');
    console.table((await database.query('SELECT message_id, work_order_id, revision FROM inbox_messages ORDER BY message_id')).rows);
    console.log('    maintenance_work_queue_read_model:');
    console.table((await database.query('SELECT work_order_id, revision, status, summary FROM maintenance_work_queue_read_model ORDER BY work_order_id')).rows);

    console.log('\nПідсумок: A відновлено після псування, B додано з первинного журналу;',
      'первинні таблиці не змінювалися.');
  } finally {
    await database.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});