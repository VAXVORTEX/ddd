import { MaintenanceWorkQueueImage } from '../../../Contracts/MaintenanceWorkQueueImage';
import { IProjectionRebuildSource } from '../ReadModels/IProjectionRebuildSource';
import { MaintenanceWorkQueueReadModel } from '../ReadModels/MaintenanceWorkQueueReadModel';
import { IWorkQueueReadModelStore } from '../ReadModels/IWorkQueueReadModelStore';

export interface RebuildResult {
  readonly imagesBuilt: number;
}

export class RebuildWorkQueueProjectionService {
  constructor(
    private readonly source: IProjectionRebuildSource,
    private readonly store: IWorkQueueReadModelStore
  ) {}

  public async rebuild(): Promise<RebuildResult> {
    const images = await this.source.loadAllImages();
    await this.store.replaceAll(images.map((image) => this.toModel(image)));
    return { imagesBuilt: images.length };
  }

  private toModel(image: MaintenanceWorkQueueImage): MaintenanceWorkQueueReadModel {
    return {
      workOrderId: image.WorkOrderId.trim().toLowerCase(),
      revision: image.Revision,
      status: image.Status.trim(),
      technicianId: image.TechnicianId.trim().toLowerCase(),
      summary: image.Summary,
      updatedAtUtc: new Date(image.UpdatedAtUtc).toISOString(),
    };
  }
}
