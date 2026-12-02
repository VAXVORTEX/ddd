import { WorkReportedV1Message } from '../../../Contracts/WorkReportedV1Message';
import { OutboxRecord } from './OutboxRecord';
import { WorkOrderSenderStatus } from './WorkOrderSenderStatus';

export interface ISenderUnitOfWork {
  findStatus(workOrderId: string): Promise<WorkOrderSenderStatus | null>;
  findOutbox(messageId: string): Promise<OutboxRecord | null>;
  findPending(): Promise<OutboxRecord | null>;
  commitReported(message: WorkReportedV1Message, outbox: OutboxRecord): Promise<void>;
  markSent(messageId: string): Promise<void>;
}
