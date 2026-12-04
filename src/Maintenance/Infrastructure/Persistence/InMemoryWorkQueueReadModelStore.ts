import { IWorkQueueReadModelStore } from '../../Application/ReadModels/IWorkQueueReadModelStore';
import { MaintenanceWorkQueueReadModel } from '../../Application/ReadModels/MaintenanceWorkQueueReadModel';

export class InMemoryWorkQueueReadModelStore implements IWorkQueueReadModelStore {
  private rows = new Map<string, MaintenanceWorkQueueReadModel>();

  public constructor(private readonly failOnReplace = false) {}

  public async load(workOrderId: string): Promise<MaintenanceWorkQueueReadModel | null> {
    return this.rows.get(workOrderId.trim().toLowerCase()) ?? null;
  }

  public async save(model: MaintenanceWorkQueueReadModel): Promise<void> {
    const rows = new Map(this.rows);
    rows.set(model.workOrderId.toLowerCase(), { ...model });
    this.rows = rows;
  }

  public async findAll(): Promise<MaintenanceWorkQueueReadModel[]> {
    return Array.from(this.rows.values()).map((row) => ({ ...row }));
  }

  public async replaceAll(models: readonly MaintenanceWorkQueueReadModel[]): Promise<void> {
    const rows = new Map<string, MaintenanceWorkQueueReadModel>();
    for (const model of models) {
      rows.set(model.workOrderId.toLowerCase(), { ...model });
    }
    if (this.failOnReplace) {
      throw new Error('Збій під час заміни проєкції: стара проєкція лишається недоторканою.');
    }
    this.rows = rows;
  }
}
