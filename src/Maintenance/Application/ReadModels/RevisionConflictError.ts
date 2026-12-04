export class RevisionConflictError extends Error {
  constructor(message: string) {
    super(`revision_conflict: ${message}`);
    this.name = 'RevisionConflictError';
  }
}
