import { MaintenanceWorkQueueImage } from '../../../Contracts/MaintenanceWorkQueueImage';
import { IWorkQueueReadModelStore } from './IWorkQueueReadModelStore';
import { MaintenanceWorkQueueImageCanonicalizer } from './MaintenanceWorkQueueImageCanonicalizer';
import { RevisionConflictError } from './RevisionConflictError';

export enum ProjectionOutcome {
  Applied = 'APPLIED',
  Duplicate = 'DUPLICATE',
  Stale = 'STALE',
}

export class WorkQueueProjector {
  constructor(
    private readonly store: IWorkQueueReadModelStore,
    private readonly canonicalizer: MaintenanceWorkQueueImageCanonicalizer
  ) {}

  public async project(image: MaintenanceWorkQueueImage): Promise<ProjectionOutcome> {
    this.assertValid(image);

    const current = await this.store.load(image.WorkOrderId);
    if (!current) {
      await this.store.save(this.toModel(image));
      return ProjectionOutcome.Applied;
    }

    if (image.Revision < current.revision) {
      return ProjectionOutcome.Stale;
    }

    if (image.Revision === current.revision) {
      const incoming = this.canonicalizer.canonicalizeImage(image);
      const existing = this.canonicalizer.canonicalizeModel(current);
      if (incoming !== existing) {
        throw new RevisionConflictError(
          `образ наряду ${image.WorkOrderId} з Revision ${image.Revision} відрізняється від уже спроєктованого стану.`
        );
      }
      return ProjectionOutcome.Duplicate;
    }

    await this.store.save(this.toModel(image));
    return ProjectionOutcome.Applied;
  }

  private toModel(image: MaintenanceWorkQueueImage) {
    return {
      workOrderId: image.WorkOrderId.trim().toLowerCase(),
      revision: image.Revision,
      status: image.Status.trim(),
      technicianId: image.TechnicianId.trim().toLowerCase(),
      summary: image.Summary,
      updatedAtUtc: new Date(image.UpdatedAtUtc).toISOString(),
    };
  }

  private assertValid(image: MaintenanceWorkQueueImage): void {
    if (!image || !image.WorkOrderId || image.WorkOrderId.trim().length === 0) {
      throw new Error('Образ проєкції без ідентифікатора наряду недопустимий.');
    }
    if (!Number.isSafeInteger(image.Revision) || image.Revision <= 0) {
      throw new Error('Revision образу має бути додатним цілим числом.');
    }
    if (!Number.isFinite(new Date(image.UpdatedAtUtc).getTime())) {
      throw new Error('UpdatedAtUtc образу має бути коректним DateTimeOffset.');
    }
  }
}
