import { WorkReportedV1Message } from '../../Contracts/WorkReportedV1Message';

export class WorkReportedV1Canonicalizer {
  public canonicalize(message: WorkReportedV1Message): string {
    return JSON.stringify({
      MessageId: message.MessageId.trim().toLowerCase(),
      Version: message.Version,
      CorrelationId: message.CorrelationId.trim().toLowerCase(),
      RepairRequestId: message.RepairRequestId.trim().toLowerCase(),
      WorkOrderId: message.WorkOrderId.trim().toLowerCase(),
      ReportId: message.ReportId.trim().toLowerCase(),
      TechnicianId: message.TechnicianId.trim().toLowerCase(),
      Revision: message.Revision,
      OccurredAtUtc: new Date(message.OccurredAtUtc).toISOString(),
      ReportedAtUtc: new Date(message.ReportedAtUtc).toISOString(),
      StateCode: message.StateCode,
      Summary: message.Summary,
    });
  }
}
