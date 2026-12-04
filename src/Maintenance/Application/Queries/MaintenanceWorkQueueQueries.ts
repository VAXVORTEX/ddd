import { IWorkQueueReadModelStore } from '../ReadModels/IWorkQueueReadModelStore';
import { MaintenanceWorkQueueReadModel } from '../ReadModels/MaintenanceWorkQueueReadModel';

export interface WorkQueueItemView {
  readonly workOrderId: string;
  readonly revision: number;
  readonly status: string;
  readonly technicianId: string;
  readonly summary: string;
  readonly updatedAtUtc: string;
}

export class MaintenanceWorkQueueQueries {
  constructor(private readonly store: IWorkQueueReadModelStore) {}

  public async list(): Promise<WorkQueueItemView[]> {
    const models = await this.store.findAll();
    return models.map((model) => this.toView(model));
  }

  public async byId(workOrderId: string): Promise<WorkQueueItemView | null> {
    const model = await this.store.load(workOrderId);
    return model ? this.toView(model) : null;
  }

  private toView(model: MaintenanceWorkQueueReadModel): WorkQueueItemView {
    return {
      workOrderId: model.workOrderId,
      revision: model.revision,
      status: model.status,
      technicianId: model.technicianId,
      summary: model.summary,
      updatedAtUtc: model.updatedAtUtc,
    };
  }
}
