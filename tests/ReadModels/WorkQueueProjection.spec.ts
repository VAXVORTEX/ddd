import { describe, expect, it } from 'vitest';
import { MaintenanceWorkQueueImage } from '../../src/Contracts/MaintenanceWorkQueueImage';
import { InMemoryWorkQueueReadModelStore } from '../../src/Maintenance/Infrastructure/Persistence/InMemoryWorkQueueReadModelStore';
import { MaintenanceWorkQueueImageCanonicalizer } from '../../src/Maintenance/Application/ReadModels/MaintenanceWorkQueueImageCanonicalizer';
import { RevisionConflictError } from '../../src/Maintenance/Application/ReadModels/RevisionConflictError';
import {
  ProjectionOutcome,
  WorkQueueProjector,
} from '../../src/Maintenance/Application/ReadModels/WorkQueueProjector';
import { MaintenanceWorkQueueQueries } from '../../src/Maintenance/Application/Queries/MaintenanceWorkQueueQueries';

const WORK_ORDER = '33333333-3333-3333-3333-333333333333';
const TECHNICIAN = '44444444-4444-4444-4444-444444444444';

function image(overrides: Partial<MaintenanceWorkQueueImage> = {}): MaintenanceWorkQueueImage {
  return {
    WorkOrderId: WORK_ORDER,
    Revision: 2,
    Status: 'REPORTED',
    TechnicianId: TECHNICIAN,
    Summary: 'Замінено підшипник',
    UpdatedAtUtc: '2026-10-01T09:30:00.000Z',
    ...overrides,
  };
}

function createProjector() {
  const store = new InMemoryWorkQueueReadModelStore();
  return {
    store,
    projector: new WorkQueueProjector(store, new MaintenanceWorkQueueImageCanonicalizer()),
    queries: new MaintenanceWorkQueueQueries(store),
  };
}

describe('WorkQueueProjection (CQRS read model)', () => {
  it('1. Команда змінює агрегат, але проєкція відстає до застосування образу', async () => {
    const { projector, queries } = createProjector();

    expect(await queries.list()).toEqual([]);

    const outcome = await projector.project(image());
    expect(outcome).toBe(ProjectionOutcome.Applied);

    expect(await queries.byId(WORK_ORDER)).toEqual({
      workOrderId: WORK_ORDER,
      revision: 2,
      status: 'REPORTED',
      technicianId: TECHNICIAN,
      summary: 'Замінено підшипник',
      updatedAtUtc: '2026-10-01T09:30:00.000Z',
    });
  });

  it('2. Повтор того самого образу ідемпотентний і не створює дублів', async () => {
    const { projector, store, queries } = createProjector();

    expect(await projector.project(image())).toBe(ProjectionOutcome.Applied);
    expect(await projector.project(image())).toBe(ProjectionOutcome.Duplicate);
    expect(await store.findAll()).toHaveLength(1);
    expect(await queries.list()).toHaveLength(1);
  });

  it('3. Устаревший образ з меншим Revision ігнорується', async () => {
    const { projector, queries } = createProjector();

    await projector.project(image({ Revision: 3, Summary: 'Актуальний опис' }));
    const outcome = await projector.project(image({ Revision: 2, Summary: 'Старий опис' }));

    expect(outcome).toBe(ProjectionOutcome.Stale);
    expect((await queries.byId(WORK_ORDER))?.summary).toBe('Актуальний опис');
    expect((await queries.byId(WORK_ORDER))?.revision).toBe(3);
  });

  it('4. Той самий Revision з іншим вмістом дає revision_conflict', async () => {
    const { projector, queries } = createProjector();

    await projector.project(image());

    await expect(projector.project(image({ Summary: 'Інший опис' }))).rejects.toBeInstanceOf(
      RevisionConflictError
    );
    await expect(projector.project(image({ Status: 'COMPLETED' }))).rejects.toThrowError(/revision_conflict/);

    expect((await queries.byId(WORK_ORDER))?.summary).toBe('Замінено підшипник');
    expect((await queries.byId(WORK_ORDER))?.status).toBe('REPORTED');
  });
});
