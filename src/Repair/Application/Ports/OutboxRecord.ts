export interface OutboxRecord {
  readonly MessageId: string;
  readonly Json: string;
  readonly Sent: boolean;
}
