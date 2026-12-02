import { describe, expect, it } from 'vitest';
import { WorkReportedV1Contract } from '../../src/Maintenance/ACL/WorkReportedV1Contract';
import { WorkReportedV1Canonicalizer } from '../../src/Maintenance/ACL/WorkReportedV1Canonicalizer';
import { WorkReportedTranslator } from '../../src/Maintenance/ACL/WorkReportedTranslator';
import { DeliverWorkReportedService } from '../../src/Maintenance/Application/Services/DeliverWorkReportedService';
import { InMemoryInboxUnitOfWork } from '../../src/Maintenance/Infrastructure/Messaging/Inbox/InMemoryInboxUnitOfWork';
import { EmitWorkReportedService } from '../../src/Repair/Application/Services/EmitWorkReportedService';
import { ReportWorkWithOutboxService } from '../../src/Repair/Application/Services/ReportWorkWithOutboxService';
import { RepeatDeliveryService } from '../../src/Repair/Application/Services/RepeatDeliveryService';
import { WorkOrderSenderStatus } from '../../src/Repair/Application/Ports/WorkOrderSenderStatus';
import { RepairWorkOrder } from '../../src/Repair/Domain/Entities/RepairWorkOrder';
import { InMemorySenderUnitOfWork } from '../../src/Repair/Infrastructure/Messaging/Outbox/InMemorySenderUnitOfWork';
import { ReceiverDeliveryClient } from '../../src/Repair/Infrastructure/Messaging/Outbox/ReceiverDeliveryClient';
import { FixedClock } from '../Support/FixedClock';

describe('DeliveryOutbox (локальна фіксація відправника)', () => {
  const checkTime = new Date('2026-10-01T10:00:00Z');
  const workOrderId = '33333333-3333-3333-3333-333333333333';
  const technicianId = '44444444-4444-4444-4444-444444444444';

  function createOrder(): RepairWorkOrder {
    return RepairWorkOrder.create(workOrderId, 1);
  }

  function createReportService(unitOfWork: InMemorySenderUnitOfWork): ReportWorkWithOutboxService {
    return new ReportWorkWithOutboxService(unitOfWork, new EmitWorkReportedService());
  }

  function createReceiver(unitOfWork: InMemoryInboxUnitOfWork): DeliverWorkReportedService {
    return new DeliverWorkReportedService(
      new WorkReportedV1Contract(),
      new WorkReportedTranslator(),
      new WorkReportedV1Canonicalizer(),
      unitOfWork,
      new FixedClock(checkTime)
    );
  }

  it('1. Звіт і Outbox фіксуються однією локальною зміною відправника', async () => {
    const unitOfWork = new InMemorySenderUnitOfWork();
    const outbox = await createReportService(unitOfWork).report(
      createOrder(),
      technicianId,
      'Замінено підшипник'
    );

    expect(await unitOfWork.findStatus(workOrderId)).toBe(WorkOrderSenderStatus.Reported);
    expect(await unitOfWork.findOutbox(outbox.MessageId)).toEqual(outbox);
    expect(outbox.Sent).toBe(false);
    expect(JSON.parse(outbox.Json).Revision).toBe(2);
  });

  it('2. Втрата підтвердження залишає Outbox невідправленим після успішного застосування', async () => {
    const senderUnit = new InMemorySenderUnitOfWork();
    const receiverUnit = new InMemoryInboxUnitOfWork();
    const outbox = await createReportService(senderUnit).report(
      createOrder(),
      technicianId,
      'Замінено підшипник'
    );

    await expect(
      new RepeatDeliveryService(senderUnit, new ReceiverDeliveryClient(createReceiver(receiverUnit), true)).deliverPending()
    ).rejects.toThrowError('Підтвердження доставлення втрачено.');

    expect(receiverUnit.appliedCount).toBe(1);
    expect((await senderUnit.findOutbox(outbox.MessageId))?.Sent).toBe(false);
  });

  it('3. Повтор після втрати підтвердження позначає доставлення без другого локального ефекту', async () => {
    const senderUnit = new InMemorySenderUnitOfWork();
    const receiverUnit = new InMemoryInboxUnitOfWork();
    const outbox = await createReportService(senderUnit).report(
      createOrder(),
      technicianId,
      'Замінено підшипник'
    );

    const losingClient = new ReceiverDeliveryClient(createReceiver(receiverUnit), true);
    await expect(new RepeatDeliveryService(senderUnit, losingClient).deliverPending()).rejects.toThrowError(
      'Підтвердження доставлення втрачено.'
    );

    const delivered = await new RepeatDeliveryService(
      senderUnit,
      new ReceiverDeliveryClient(createReceiver(receiverUnit))
    ).deliverPending();

    expect(delivered?.Sent).toBe(true);
    expect(senderUnit.sentCount).toBe(1);
    expect(receiverUnit.appliedCount).toBe(1);
    expect(receiverUnit.inboxSize).toBe(1);
  });

  it('4. Відмова перед фіксацією відправника залишає наряд і Outbox незмінними', async () => {
    const unitOfWork = new InMemorySenderUnitOfWork(true);

    await expect(
      createReportService(unitOfWork).report(createOrder(), technicianId, 'Замінено підшипник')
    ).rejects.toThrowError('Збій перед локальною фіксацією відправника.');

    expect(await unitOfWork.findStatus(workOrderId)).toBeNull();
    expect(await unitOfWork.findPending()).toBeNull();
  });
});
