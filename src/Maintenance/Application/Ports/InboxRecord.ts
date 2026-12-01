export interface InboxRecord {
  readonly messageId: string;
  readonly canonical: string;
  readonly workOrderId: string;
  readonly revision: number;
}
