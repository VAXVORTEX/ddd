import { ContractViolationError } from './ContractViolationError';

export class InboxConflictError extends ContractViolationError {
  constructor(message: string) {
    super(message);
    this.name = 'InboxConflictError';
  }
}
