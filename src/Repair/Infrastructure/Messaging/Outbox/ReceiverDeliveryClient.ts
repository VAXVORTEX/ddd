import { DeliveryReceipt } from '../../../../Contracts/DeliveryReceipt';
import { WorkReportedV1Message } from '../../../../Contracts/WorkReportedV1Message';
import { DeliverWorkReportedService } from '../../../../Maintenance/Application/Services/DeliverWorkReportedService';
import { IDeliveryClient } from '../../../Application/Ports/IDeliveryClient';

export class ReceiverDeliveryClient implements IDeliveryClient {
  constructor(
    private readonly receiver: DeliverWorkReportedService,
    private readonly loseAcknowledgement = false
  ) {}

  public async deliver(json: string): Promise<DeliveryReceipt> {
    const message = JSON.parse(json) as WorkReportedV1Message;
    const result = await this.receiver.handle(message);

    if (this.loseAcknowledgement) {
      throw new Error('Підтвердження доставлення втрачено.');
    }

    return result.receipt;
  }
}
