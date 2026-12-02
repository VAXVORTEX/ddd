import { DeliveryReceipt } from '../../../Contracts/DeliveryReceipt';

export interface IDeliveryClient {
  deliver(json: string): Promise<DeliveryReceipt>;
}
