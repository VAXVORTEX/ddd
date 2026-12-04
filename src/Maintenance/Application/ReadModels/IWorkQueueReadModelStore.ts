import { MaintenanceWorkQueueReadModel } from './MaintenanceWorkQueueReadModel';

export interface IWorkQueueReadModelStore {
  load(workOrderId: string): Promise<MaintenanceWorkQueueReadModel | null>;
  save(model: MaintenanceWorkQueueReadModel): Promise<void>;
  findAll(): Promise<MaintenanceWorkQueueReadModel[]>;

  replaceAll(models: readonly MaintenanceWorkQueueReadModel[]): Promise<void>;
}
