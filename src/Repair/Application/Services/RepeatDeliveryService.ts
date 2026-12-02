import { DeliveryReceipt } from '../../../Contracts/DeliveryReceipt';
import { IDeliveryClient } from '../Ports/IDeliveryClient';
import { ISenderUnitOfWork } from '../Ports/ISenderUnitOfWork';
import { OutboxRecord } from '../Ports/OutboxRecord';

export class RepeatDeliveryService {
  constructor(
    private readonly unitOfWork: ISenderUnitOfWork,
    private readonly client: IDeliveryClient
  ) {}

  public async deliverPending(): Promise<OutboxRecord | null> {
    const pending = await this.unitOfWork.findPending();
    if (!pending) {
      return null;
    }

    const receipt = await this.client.deliver(pending.Json);
    if (receipt !== DeliveryReceipt.Applied && receipt !== DeliveryReceipt.Duplicate) {
      throw new Error('Одержувач повернув невідомий результат доставлення.');
    }

    await this.unitOfWork.markSent(pending.MessageId);
    return this.unitOfWork.findOutbox(pending.MessageId);
  }
}
