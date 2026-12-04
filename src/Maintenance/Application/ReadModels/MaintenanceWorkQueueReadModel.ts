export interface MaintenanceWorkQueueReadModel {
  readonly workOrderId: string;
  readonly revision: number;
  readonly status: string;
  readonly technicianId: string;
  readonly summary: string;
  readonly updatedAtUtc: string;
}
