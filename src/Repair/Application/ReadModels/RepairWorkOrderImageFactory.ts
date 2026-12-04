import { MaintenanceWorkQueueImage } from '../../../Contracts/MaintenanceWorkQueueImage';
import { RepairWorkOrder } from '../../Domain/Entities/RepairWorkOrder';

export class RepairWorkOrderImageFactory {
  public build(
    order: RepairWorkOrder,
    technicianId: string,
    summary: string,
    updatedAtUtc: Date
  ): MaintenanceWorkQueueImage {
    if (!order.id || order.id.trim().length === 0) {
      throw new Error('Наряд без ідентифікатора не може бути проєктований.');
    }
    return {
      WorkOrderId: order.id,
      Revision: order.revision,
      Status: order.state,
      TechnicianId: technicianId,
      Summary: summary,
      UpdatedAtUtc: new Date(updatedAtUtc.getTime()).toISOString(),
    };
  }
}