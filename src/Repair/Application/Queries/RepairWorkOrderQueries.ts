import { RepairWorkOrderSnapshot } from '../ReadModels/RepairWorkOrderSnapshot';

export interface IWorkOrderSnapshotReader {
  findById(workOrderId: string): Promise<RepairWorkOrderSnapshot | null>;
}

export interface RepairWorkOrderView {
  readonly workOrderId: string;
  readonly revision: number;
  readonly state: string;
  readonly technicianId: string;
  readonly summary: string;
  readonly updatedAtUtc: string;
}

export class RepairWorkOrderQueries {
  constructor(private readonly reader: IWorkOrderSnapshotReader) {}

  public async byId(workOrderId: string): Promise<RepairWorkOrderView | null> {
    const snapshot = await this.reader.findById(workOrderId);
    if (!snapshot) {
      return null;
    }
    return {
      workOrderId: snapshot.workOrderId,
      revision: snapshot.revision,
      state: snapshot.stateCode,
      technicianId: snapshot.technicianId,
      summary: snapshot.summary,
      updatedAtUtc: snapshot.updatedAtUtc,
    };
  }
}