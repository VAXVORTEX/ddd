import { WorkReport } from '../../Domain/Entities/WorkReport';
import { MessageId } from '../../Domain/ValueObjects/MessageId';
import { WorkOrderId } from '../../Domain/ValueObjects/WorkOrderId';
import { WorkOrderRevision } from '../../Domain/ValueObjects/WorkOrderRevision';
import { InboxRecord } from './InboxRecord';

export interface IInboxUnitOfWork {
  findByMessageId(messageId: MessageId): Promise<WorkReport | null>;
  findInbox(messageId: MessageId): Promise<InboxRecord | null>;
  findLastRevision(workOrderId: WorkOrderId): Promise<WorkOrderRevision | null>;
  commit(report: WorkReport, inboxRecord: InboxRecord): Promise<void>;
}
