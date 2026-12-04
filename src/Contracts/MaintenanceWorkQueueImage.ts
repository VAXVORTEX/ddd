export interface MaintenanceWorkQueueImage {
  readonly WorkOrderId: string;
  readonly Revision: number;
  readonly Status: string;
  readonly TechnicianId: string;
  readonly Summary: string;
  readonly UpdatedAtUtc: string;
}
