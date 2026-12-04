import { ContractVersion } from '../../../Domain/ValueObjects/ContractVersion';
import { CorrelationId } from '../../../Domain/ValueObjects/CorrelationId';
import { FactTimes } from '../../../Domain/ValueObjects/FactTimes';
import { MessageId } from '../../../Domain/ValueObjects/MessageId';
import { RepairRequestId } from '../../../Domain/ValueObjects/RepairRequestId';
import { ReportId } from '../../../Domain/ValueObjects/ReportId';
import { Summary } from '../../../Domain/ValueObjects/Summary';
import { TechnicianId } from '../../../Domain/ValueObjects/TechnicianId';
import { WorkOrderId } from '../../../Domain/ValueObjects/WorkOrderId';
import { WorkOrderRevision } from '../../../Domain/ValueObjects/WorkOrderRevision';
import { WorkStateCode } from '../../../Domain/ValueObjects/WorkStateCode';
import { ValidatedWorkReportedV1 } from '../../../ACL/ValidatedWorkReportedV1';
import { WorkReport } from '../../../Domain/Entities/WorkReport';

export type MaintenanceReportRow = {
  message_id: string;
  correlation_id: string;
  repair_request_id: string;
  work_order_id: string;
  report_id: string;
  technician_id: string;
  revision: number;
  contract_version: number;
  state_code: string;
  summary: string;
  occurred_at_utc: Date;
  reported_at_utc: Date;
  registered_at_utc: Date;
};

export const REPORT_COLUMNS =
  'message_id, correlation_id, repair_request_id, work_order_id, report_id, technician_id, ' +
  'revision, contract_version, state_code, summary, occurred_at_utc, reported_at_utc, registered_at_utc';

function toStateCode(value: string): WorkStateCode {
  if (value === WorkStateCode.Reported || value === WorkStateCode.Completed) {
    return value;
  }
  throw new Error(`Непідтримуваний StateCode у PostgreSQL: ${value}`);
}

export function mapReportRow(row: MaintenanceReportRow): WorkReport {
  const validated = ValidatedWorkReportedV1.create(
    new MessageId(row.message_id),
    ContractVersion.create(row.contract_version),
    new CorrelationId(row.correlation_id),
    new RepairRequestId(row.repair_request_id),
    new WorkOrderId(row.work_order_id),
    new ReportId(row.report_id),
    new TechnicianId(row.technician_id),
    WorkOrderRevision.create(row.revision),
    FactTimes.create(new Date(row.occurred_at_utc), new Date(row.reported_at_utc)),
    toStateCode(row.state_code),
    Summary.create(row.summary)
  );
  return WorkReport.register(validated, new Date(row.registered_at_utc));
}
