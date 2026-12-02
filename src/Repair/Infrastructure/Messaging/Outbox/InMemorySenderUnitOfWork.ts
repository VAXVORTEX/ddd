import { WorkReportedV1Message } from '../../../../Contracts/WorkReportedV1Message';
import { ISenderUnitOfWork } from '../../../Application/Ports/ISenderUnitOfWork';
import { OutboxRecord } from '../../../Application/Ports/OutboxRecord';
import { WorkOrderSenderStatus } from '../../../Application/Ports/WorkOrderSenderStatus';

export class InMemorySenderUnitOfWork implements ISenderUnitOfWork {
  private state = {
    statuses: new Map<string, WorkOrderSenderStatus>(),
    outbox: new Map<string, OutboxRecord>(),
  };

  constructor(private readonly failBeforeCommit = false) {}

  public get sentCount(): number {
    return Array.from(this.state.outbox.values()).filter((item) => item.Sent).length;
  }

  public async findStatus(workOrderId: string): Promise<WorkOrderSenderStatus | null> {
    return this.state.statuses.get(workOrderId.toLowerCase()) ?? null;
  }

  public async findOutbox(messageId: string): Promise<OutboxRecord | null> {
    return this.state.outbox.get(messageId.toLowerCase()) ?? null;
  }

  public async findPending(): Promise<OutboxRecord | null> {
    return Array.from(this.state.outbox.values()).find((item) => !item.Sent) ?? null;
  }

  public async commitReported(message: WorkReportedV1Message, outbox: OutboxRecord): Promise<void> {
    const statuses = new Map(this.state.statuses);
    const box = new Map(this.state.outbox);

    statuses.set(message.WorkOrderId.toLowerCase(), WorkOrderSenderStatus.Reported);
    box.set(outbox.MessageId.toLowerCase(), { ...outbox });

    if (this.failBeforeCommit) {
      throw new Error('Збій перед локальною фіксацією відправника.');
    }

    this.state = { statuses, outbox: box };
  }

  public async markSent(messageId: string): Promise<void> {
    const box = new Map(this.state.outbox);
    const item = box.get(messageId.toLowerCase());
    if (!item) {
      throw new Error('Запис Outbox відсутній.');
    }

    box.set(messageId.toLowerCase(), { ...item, Sent: true });
    this.state = { ...this.state, outbox: box };
  }
}
