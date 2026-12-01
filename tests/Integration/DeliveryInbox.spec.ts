import { describe, expect, it } from 'vitest';
import { DeliveryReceipt } from '../../src/Contracts/DeliveryReceipt';
import { WorkReportedV1Contract } from '../../src/Maintenance/ACL/WorkReportedV1Contract';
import { WorkReportedV1Canonicalizer } from '../../src/Maintenance/ACL/WorkReportedV1Canonicalizer';
import { WorkReportedTranslator } from '../../src/Maintenance/ACL/WorkReportedTranslator';
import { DeliverWorkReportedService } from '../../src/Maintenance/Application/Services/DeliverWorkReportedService';
import { InMemoryInboxUnitOfWork } from '../../src/Maintenance/Infrastructure/Messaging/Inbox/InMemoryInboxUnitOfWork';
import { FixedClock } from '../Support/FixedClock';
import { createWorkReportedMessage } from '../Support/WorkReportedV1Samples';

describe('DeliveryInbox (локальна фіксація одержувача)', () => {
  const checkTime = new Date('2026-10-01T10:00:00Z');

  function createService(unitOfWork: InMemoryInboxUnitOfWork): DeliverWorkReportedService {
    return new DeliverWorkReportedService(
      new WorkReportedV1Contract(),
      new WorkReportedTranslator(),
      new WorkReportedV1Canonicalizer(),
      unitOfWork,
      new FixedClock(checkTime)
    );
  }

  it('1. Нове повідомлення застосовується один раз і разом фіксується в Inbox', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork();
    const result = await createService(unitOfWork).handle(createWorkReportedMessage());

    expect(result.receipt).toBe(DeliveryReceipt.Applied);
    expect(result.report.times.occurredAt.toISOString()).toBe('2026-10-01T09:30:00.000Z');
    expect(unitOfWork.appliedCount).toBe(1);
    expect(unitOfWork.inboxSize).toBe(1);
  });

  it('2. Точний повтор після втрати підтвердження не створює другий локальний ефект', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork();
    const service = createService(unitOfWork);
    const first = await service.handle(createWorkReportedMessage());
    const second = await service.handle(createWorkReportedMessage());

    expect(first.receipt).toBe(DeliveryReceipt.Applied);
    expect(second.receipt).toBe(DeliveryReceipt.Duplicate);
    expect(second.report).toBe(first.report);
    expect(unitOfWork.appliedCount).toBe(1);
    expect(unitOfWork.inboxSize).toBe(1);
  });

  it('3. Повтор зі зміненим змістом під тим самим MessageId відхиляється', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork();
    const service = createService(unitOfWork);
    await service.handle(createWorkReportedMessage());

    await expect(
      service.handle(createWorkReportedMessage({ Summary: 'Інший результат' }))
    ).rejects.toThrowError(/змінив канонічний зміст/);

    expect(unitOfWork.appliedCount).toBe(1);
    expect(unitOfWork.inboxSize).toBe(1);
  });

  it('4. Відмова перед фіксацією залишає звіт і Inbox незмінними', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork(true);

    await expect(createService(unitOfWork).handle(createWorkReportedMessage())).rejects.toThrowError(
      'Збій перед локальною фіксацією одержувача.'
    );

    expect(unitOfWork.appliedCount).toBe(0);
    expect(unitOfWork.inboxSize).toBe(0);
  });

  it('5. Пропущена ревізія відхиляється без зміни стану одержувача', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork();
    const service = createService(unitOfWork);
    await service.handle(createWorkReportedMessage());

    await expect(
      service.handle(
        createWorkReportedMessage({
          MessageId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
          Revision: 3,
        })
      )
    ).rejects.toThrowError(/Очікується наступна ревізія наряду/);

    expect(unitOfWork.appliedCount).toBe(1);
    expect(unitOfWork.inboxSize).toBe(1);
  });

  it('6. Непідтримуваний код стану не потрапляє до Inbox', async () => {
    const unitOfWork = new InMemoryInboxUnitOfWork();

    await expect(
      createService(unitOfWork).handle(createWorkReportedMessage({ StateCode: 'COMPLETED' }))
    ).rejects.toThrowError(/потрібна нова погоджена версія/);

    expect(unitOfWork.appliedCount).toBe(0);
    expect(unitOfWork.inboxSize).toBe(0);
  });
});
