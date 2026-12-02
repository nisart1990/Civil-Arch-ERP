import { Injectable } from '@nestjs/common';

export interface CpmTaskInput {
  id: string;
  durationDays: number;
}

export interface CpmDependencyInput {
  predecessorId: string;
  successorId: string;
  dependencyType: 'FS' | 'SS' | 'FF' | 'SF' | string;
  lagDays: number;
}

export interface CpmTaskResult {
  id: string;
  earlyStart: number;
  earlyFinish: number;
  lateStart: number;
  lateFinish: number;
  totalFloat: number;
  isCritical: boolean;
}

@Injectable()
export class CpmService {
  calculateCriticalPath(
    tasks: CpmTaskInput[],
    dependencies: CpmDependencyInput[],
  ): { projectDurationDays: number; results: CpmTaskResult[] } {
    if (tasks.length === 0) {
      return { projectDurationDays: 0, results: [] };
    }

    const taskMap = new Map<string, CpmTaskInput>(tasks.map((t) => [t.id, t]));
    const inDegree = new Map<string, number>(tasks.map((t) => [t.id, 0]));
    const outgoing = new Map<string, CpmDependencyInput[]>(tasks.map((t) => [t.id, []]));
    const incoming = new Map<string, CpmDependencyInput[]>(tasks.map((t) => [t.id, []]));

    for (const dep of dependencies) {
      if (!taskMap.has(dep.predecessorId) || !taskMap.has(dep.successorId)) continue;
      outgoing.get(dep.predecessorId)!.push(dep);
      incoming.get(dep.successorId)!.push(dep);
      inDegree.set(dep.successorId, (inDegree.get(dep.successorId) ?? 0) + 1);
    }

    // Topological sort (Kahn's algorithm)
    const queue: string[] = [];
    for (const [id, deg] of inDegree.entries()) {
      if (deg === 0) queue.push(id);
    }

    const topoOrder: string[] = [];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      topoOrder.push(curr);
      for (const dep of outgoing.get(curr) ?? []) {
        const nextDeg = (inDegree.get(dep.successorId) ?? 1) - 1;
        inDegree.set(dep.successorId, nextDeg);
        if (nextDeg === 0) queue.push(dep.successorId);
      }
    }

    // Forward pass
    const earlyStart = new Map<string, number>();
    const earlyFinish = new Map<string, number>();

    for (const id of topoOrder) {
      const task = taskMap.get(id)!;
      let es = 0;
      for (const dep of incoming.get(id) ?? []) {
        const predEs = earlyStart.get(dep.predecessorId) ?? 0;
        const predEf = earlyFinish.get(dep.predecessorId) ?? 0;
        if (dep.dependencyType === 'SS') {
          es = Math.max(es, predEs + dep.lagDays);
        } else if (dep.dependencyType === 'FF') {
          es = Math.max(es, predEf + dep.lagDays - task.durationDays);
        } else {
          // FS (default)
          es = Math.max(es, predEf + dep.lagDays);
        }
      }
      earlyStart.set(id, es);
      earlyFinish.set(id, es + task.durationDays);
    }

    const projectDurationDays = Math.max(0, ...Array.from(earlyFinish.values()));

    // Backward pass
    const lateStart = new Map<string, number>();
    const lateFinish = new Map<string, number>();

    for (let i = topoOrder.length - 1; i >= 0; i--) {
      const id = topoOrder[i];
      const task = taskMap.get(id)!;
      const succs = outgoing.get(id) ?? [];
      let lf = projectDurationDays;

      if (succs.length > 0) {
        lf = Infinity;
        for (const dep of succs) {
          const succLs = lateStart.get(dep.successorId) ?? projectDurationDays;
          const succLf = lateFinish.get(dep.successorId) ?? projectDurationDays;
          if (dep.dependencyType === 'SS') {
            lf = Math.min(lf, succLs - dep.lagDays + task.durationDays);
          } else if (dep.dependencyType === 'FF') {
            lf = Math.min(lf, succLf - dep.lagDays);
          } else {
            lf = Math.min(lf, succLs - dep.lagDays);
          }
        }
      }

      lateFinish.set(id, lf);
      lateStart.set(id, lf - task.durationDays);
    }

    const results: CpmTaskResult[] = topoOrder.map((id) => {
      const es = earlyStart.get(id) ?? 0;
      const ef = earlyFinish.get(id) ?? 0;
      const ls = lateStart.get(id) ?? 0;
      const lf = lateFinish.get(id) ?? 0;
      const totalFloat = ls - es;
      return {
        id,
        earlyStart: es,
        earlyFinish: ef,
        lateStart: ls,
        lateFinish: lf,
        totalFloat,
        isCritical: totalFloat === 0,
      };
    });

    return { projectDurationDays, results };
  }
}
