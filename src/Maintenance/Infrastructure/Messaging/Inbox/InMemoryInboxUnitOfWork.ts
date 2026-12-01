import { WorkReport } from '../../../Domain/Entities/WorkReport';
import { IInboxUnitOfWork } from '../../../Application/Ports/IInboxUnitOfWork';
import { InboxRecord } from '../../../Application/Ports/InboxRecord';
import { MessageId } from '../../../Domain/ValueObjects/MessageId';
import { WorkOrderId } from '../../../Domain/ValueObjects/WorkOrderId';
import { WorkOrderRevision } from '../../../Domain/ValueObjects/WorkOrderRevision';

export class InMemoryInboxUnitOfWork implements IInboxUnitOfWork {
  private state = {
    reports: new Map<string, WorkReport>(),
    inbox: new Map<string, InboxRecord>(),
    revisions: new Map<string, number>(),
  };

  constructor(private readonly failBeforeCommit = false) {}

  public get appliedCount(): number {
    return this.state.reports.size;
  }

  public get inboxSize(): number {
    return this.state.inbox.size;
  }

  public async findByMessageId(messageId: MessageId): Promise<WorkReport | null> {
    return this.state.reports.get(messageId.value.toLowerCase()) ?? null;
  }

  public async findInbox(messageId: MessageId): Promise<InboxRecord | null> {
    return this.state.inbox.get(messageId.value.toLowerCase()) ?? null;
  }

  public async findLastRevision(workOrderId: WorkOrderId): Promise<WorkOrderRevision | null> {
    const value = this.state.revisions.get(workOrderId.value.toLowerCase());
    return value === undefined ? null : WorkOrderRevision.create(value);
  }

  public async commit(report: WorkReport, inboxRecord: InboxRecord): Promise<void> {
    const reports = new Map(this.state.reports);
    const inbox = new Map(this.state.inbox);
    const revisions = new Map(this.state.revisions);

    reports.set(inboxRecord.messageId, report);
    inbox.set(inboxRecord.messageId, { ...inboxRecord });
    revisions.set(inboxRecord.workOrderId, inboxRecord.revision);

    if (this.failBeforeCommit) {
      throw new Error('Збій перед локальною фіксацією одержувача.');
    }

    this.state = { reports, inbox, revisions };
  }
}
