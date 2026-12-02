import { describe, expect, it } from 'vitest';
import { OfflineSyncService } from './offline-sync.service';

describe('OfflineSyncService (Server-Authoritative Field Sync)', () => {
  const service = new OfflineSyncService();

  it('syncs valid offline DPR and Attendance drafts', () => {
    const seen = new Set<string>();
    const res = service.evaluateMutation(
      {
        clientMutationId: 'mut-001',
        entityType: 'DPR',
        expectedVersion: 1,
        payload: { weather: 'Clear', status: 'SUBMITTED' },
      },
      seen,
      1,
    );
    expect(res.status).toBe('SYNCED');
  });

  it('prevents duplicate submissions using clientMutationId', () => {
    const seen = new Set<string>(['mut-001']);
    const res = service.evaluateMutation(
      {
        clientMutationId: 'mut-001',
        entityType: 'ATTENDANCE',
        payload: { workerId: 'w-1', status: 'PRESENT' },
      },
      seen,
    );
    expect(res.status).toBe('DUPLICATE_IGNORED');
  });

  it('detects version conflicts when server record has advanced', () => {
    const seen = new Set<string>();
    const res = service.evaluateMutation(
      {
        clientMutationId: 'mut-002',
        entityType: 'DPR',
        expectedVersion: 1,
        payload: { remarks: 'Updated offline' },
      },
      seen,
      2,
    );
    expect(res.status).toBe('CONFLICT');
    expect(res.reason).toContain('expected v1, server is at v2');
  });

  it('rejects offline attempts to perform critical approvals or financial postings', () => {
    const seen = new Set<string>();
    const approvalAttempt = service.evaluateMutation(
      {
        clientMutationId: 'mut-003',
        entityType: 'DPR',
        payload: { status: 'APPROVED' },
      },
      seen,
    );
    expect(approvalAttempt.status).toBe('REJECTED_AUTH');

    const financialAttempt = service.evaluateMutation(
      {
        clientMutationId: 'mut-004',
        entityType: 'MEASUREMENT',
        payload: { financialPosting: true },
      },
      seen,
    );
    expect(financialAttempt.status).toBe('REJECTED_AUTH');
  });
});
