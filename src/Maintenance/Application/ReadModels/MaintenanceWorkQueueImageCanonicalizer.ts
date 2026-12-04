import { MaintenanceWorkQueueImage } from '../../../Contracts/MaintenanceWorkQueueImage';
import { MaintenanceWorkQueueReadModel } from './MaintenanceWorkQueueReadModel';

export class MaintenanceWorkQueueImageCanonicalizer {
  public canonicalizeImage(image: MaintenanceWorkQueueImage): string {
    return JSON.stringify({
      workOrderId: image.WorkOrderId.trim().toLowerCase(),
      revision: image.Revision,
      status: image.Status.trim(),
      technicianId: image.TechnicianId.trim().toLowerCase(),
      summary: image.Summary,
      updatedAtUtc: new Date(image.UpdatedAtUtc).toISOString(),
    });
  }

  public canonicalizeModel(model: MaintenanceWorkQueueReadModel): string {
    return JSON.stringify({
      workOrderId: model.workOrderId.trim().toLowerCase(),
      revision: model.revision,
      status: model.status.trim(),
      technicianId: model.technicianId.trim().toLowerCase(),
      summary: model.summary,
      updatedAtUtc: new Date(model.updatedAtUtc).toISOString(),
    });
  }
}
