import { DeliveryReceipt } from '../../../Contracts/DeliveryReceipt';
import { WorkReportedV1Message } from '../../../Contracts/WorkReportedV1Message';
import { ContractViolationError } from '../../ACL/ContractViolationError';
import { InboxConflictError } from '../../ACL/InboxConflictError';
import { WorkReportedTranslator } from '../../ACL/WorkReportedTranslator';
import { WorkReportedV1Canonicalizer } from '../../ACL/WorkReportedV1Canonicalizer';
import { WorkReportedV1Contract } from '../../ACL/WorkReportedV1Contract';
import { IClock } from '../Ports/IClock';
import { DeliveryResult } from '../Ports/DeliveryResult';
import { IInboxUnitOfWork } from '../Ports/IInboxUnitOfWork';
import { InboxRecord } from '../Ports/InboxRecord';

export class DeliverWorkReportedService {
  constructor(
    private readonly contract: WorkReportedV1Contract,
    private readonly translator: WorkReportedTranslator,
    private readonly canonicalizer: WorkReportedV1Canonicalizer,
    private readonly unitOfWork: IInboxUnitOfWork,
    private readonly clock: IClock
  ) {}

  public async handle(message: WorkReportedV1Message): Promise<DeliveryResult> {
    const checkTime = this.clock.now();
    const validated = this.contract.validate(message, checkTime);
    const canonical = this.canonicalizer.canonicalize(message);

    const existing = await this.unitOfWork.findByMessageId(validated.messageId);
    const inboxRecord = await this.unitOfWork.findInbox(validated.messageId);

    if (existing && inboxRecord) {
      if (inboxRecord.canonical !== canonical) {
        throw new InboxConflictError(
          `Повтор повідомлення ${validated.messageId.value} змінив канонічний зміст під тим самим MessageId.`
        );
      }
      return { report: existing, receipt: DeliveryReceipt.Duplicate };
    }

    if (existing || inboxRecord) {
      throw new InboxConflictError(
        `Виявлено частковий стан повідомлення ${validated.messageId.value}: звіт або запис Inbox існує окремо.`
      );
    }

    const lastRevision = await this.unitOfWork.findLastRevision(validated.workOrderId);
    if (lastRevision && !validated.revision.isNextAfter(lastRevision)) {
      throw new ContractViolationError(
        `Очікується наступна ревізія наряду ${validated.workOrderId.value}: після ${lastRevision.value} має бути ${lastRevision.value + 1}.`
      );
    }

    const report = this.translator.translate(validated, checkTime);
    const record: InboxRecord = {
      messageId: validated.messageId.value.toLowerCase(),
      canonical,
      workOrderId: validated.workOrderId.value.toLowerCase(),
      revision: validated.revision.value,
    };

    await this.unitOfWork.commit(report, record);
    return { report, receipt: DeliveryReceipt.Applied };
  }
}
