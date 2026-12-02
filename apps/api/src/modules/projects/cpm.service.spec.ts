import { describe, expect, it } from 'vitest';
import { CpmService } from './cpm.service';

describe('Critical Path Method (CPM) Scheduler', () => {
  const cpm = new CpmService();

  it('computes forward/backward pass, total float, and critical path for FS dependencies', () => {
    const tasks = [
      { id: 'A', durationDays: 5 }, // Excavation
      { id: 'B', durationDays: 10 }, // Foundation (critical)
      { id: 'C', durationDays: 4 }, // Site Fencing (non-critical, float = 6)
      { id: 'D', durationDays: 8 }, // Superstructure (critical)
    ];

    const deps = [
      { predecessorId: 'A', successorId: 'B', dependencyType: 'FS', lagDays: 0 },
      { predecessorId: 'A', successorId: 'C', dependencyType: 'FS', lagDays: 0 },
      { predecessorId: 'B', successorId: 'D', dependencyType: 'FS', lagDays: 0 },
      { predecessorId: 'C', successorId: 'D', dependencyType: 'FS', lagDays: 0 },
    ];

    const { projectDurationDays, results } = cpm.calculateCriticalPath(tasks, deps);
    expect(projectDurationDays).toBe(23); // 5 + 10 + 8

    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.A.isCritical).toBe(true);
    expect(byId.B.isCritical).toBe(true);
    expect(byId.D.isCritical).toBe(true);
    expect(byId.C.isCritical).toBe(false);
    expect(byId.C.totalFloat).toBe(6);
  });

  it('supports SS (Start-to-Start) with lag days', () => {
    const tasks = [
      { id: 'T1', durationDays: 10 },
      { id: 'T2', durationDays: 8 },
    ];
    const deps = [{ predecessorId: 'T1', successorId: 'T2', dependencyType: 'SS', lagDays: 4 }];
    const { projectDurationDays, results } = cpm.calculateCriticalPath(tasks, deps);
    expect(projectDurationDays).toBe(12); // T2 starts at day 4, finishes at day 12
    const t2 = results.find((r) => r.id === 'T2')!;
    expect(t2.earlyStart).toBe(4);
    expect(t2.isCritical).toBe(true);
  });
});
