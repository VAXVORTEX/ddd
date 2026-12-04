export interface RepairWorkOrderSnapshot {
  readonly workOrderId: string;
  readonly revision: number;
  readonly stateCode: string;
  readonly technicianId: string;
  readonly summary: string;
  readonly updatedAtUtc: string;
}