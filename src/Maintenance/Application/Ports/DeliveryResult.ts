import { DeliveryReceipt } from '../../../Contracts/DeliveryReceipt';
import { WorkReport } from '../../Domain/Entities/WorkReport';

export interface DeliveryResult {
  readonly report: WorkReport;
  readonly receipt: DeliveryReceipt;
}
