import { Injectable } from '@nestjs/common';

export interface OfflineMutationItem {
  clientMutationId: string;
  entityType: 'DPR' | 'ATTENDANCE' | 'MEASUREMENT' | 'INSPECTION' | 'MATERIAL_REQUEST' | 'INCIDENT';
  expectedVersion?: number;
  payload: Record<string, unknown>;
}

export interface SyncItemResult {
  clientMutationId: string;
  status: 'SYNCED' | 'DUPLICATE_IGNORED' | 'CONFLICT' | 'REJECTED_AUTH';
  reason?: string;
}

/**
 * Pure server-authoritative offline sync evaluator.
 * - Prevents duplicates via clientMutationId
 * - Detects version conflicts before applying updates
 * - Blocks offline financial posting or critical approval bypasses
 */
@Injectable()
export class OfflineSyncService {
  evaluateMutation(
    item: OfflineMutationItem,
    alreadySyncedIds: Set<string>,
    currentServerVersion?: number,
  ): SyncItemResult {
    if (alreadySyncedIds.has(item.clientMutationId)) {
      return {
        clientMutationId: item.clientMutationId,
        status: 'DUPLICATE_IGNORED',
        reason: 'Mutation already processed on server',
      };
    }

    const requestedStatus = String(item.payload.status ?? '').toUpperCase();
    if (
      requestedStatus === 'APPROVED' ||
      requestedStatus === 'POSTED' ||
      item.payload.financialPosting === true
    ) {
      return {
        clientMutationId: item.clientMutationId,
        status: 'REJECTED_AUTH',
        reason: 'Critical approvals and financial postings are server-authoritative and cannot be performed offline.',
      };
    }

    if (
      item.expectedVersion !== undefined &&
      currentServerVersion !== undefined &&
      item.expectedVersion !== currentServerVersion
    ) {
      return {
        clientMutationId: item.clientMutationId,
        status: 'CONFLICT',
        reason: `Version conflict: client expected v${item.expectedVersion}, server is at v${currentServerVersion}`,
      };
    }

    return {
      clientMutationId: item.clientMutationId,
      status: 'SYNCED',
    };
  }
}
