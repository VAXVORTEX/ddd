import { WorkReportedV1Message } from '../../../Contracts/WorkReportedV1Message';
import { RepairWorkOrder } from '../../Domain/Entities/RepairWorkOrder';
import { OutboxRecord } from '../Ports/OutboxRecord';
import { ISenderUnitOfWork } from '../Ports/ISenderUnitOfWork';
import { WorkOrderSenderStatus } from '../Ports/WorkOrderSenderStatus';
import { EmitWorkReportedService } from './EmitWorkReportedService';

export class ReportWorkWithOutboxService {
  constructor(
    private readonly unitOfWork: ISenderUnitOfWork,
    private readonly emitter: EmitWorkReportedService
  ) {}

  public async report(order: RepairWorkOrder, technicianId: string, summary: string): Promise<OutboxRecord> {
    const status = await this.unitOfWork.findStatus(order.id);
    if (status === WorkOrderSenderStatus.Reported) {
      throw new Error('Наряд уже має зафіксований звіт.');
    }

    const message: WorkReportedV1Message = this.emitter.emit(order, technicianId, summary);
    const existing = await this.unitOfWork.findOutbox(message.MessageId);
    if (existing) {
      return existing;
    }

    const outbox: OutboxRecord = {
      MessageId: message.MessageId,
      Json: JSON.stringify(message),
      Sent: false,
    };

    await this.unitOfWork.commitReported(message, outbox);
    return outbox;
  }
}
