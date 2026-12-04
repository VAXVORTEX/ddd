import { MaintenanceWorkQueueImage } from '../../../Contracts/MaintenanceWorkQueueImage';

export interface IProjectionRebuildSource {
  loadAllImages(): Promise<MaintenanceWorkQueueImage[]>;
}
