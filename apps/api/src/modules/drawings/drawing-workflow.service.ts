import { BadRequestException, Injectable } from '@nestjs/common';
import {
  DRAWING_FILE_CAPABILITIES,
  type DrawingFileCapability,
  type DrawingStatus,
} from '@erp/shared-types';

export type DrawingTransitionAction =
  | 'SUBMIT_FOR_CHECK'
  | 'REQUEST_REVISION'
  | 'APPROVE'
  | 'ISSUE'
  | 'SUPERSEDE'
  | 'REJECT'
  | 'WITHDRAW'
  | 'RESUBMIT';

const VALID_TRANSITIONS: Record<DrawingStatus, Partial<Record<DrawingTransitionAction, DrawingStatus>>> = {
  DRAFT: {
    SUBMIT_FOR_CHECK: 'INTERNAL_CHECKING',
    WITHDRAW: 'WITHDRAWN',
  },
  INTERNAL_CHECKING: {
    REQUEST_REVISION: 'REVISION_REQUIRED',
    APPROVE: 'APPROVED',
    REJECT: 'REJECTED',
    WITHDRAW: 'WITHDRAWN',
  },
  REVISION_REQUIRED: {
    RESUBMIT: 'INTERNAL_CHECKING',
    WITHDRAW: 'WITHDRAWN',
  },
  APPROVED: {
    ISSUE: 'ISSUED',
    REJECT: 'REJECTED',
  },
  ISSUED: {
    SUPERSEDE: 'SUPERSEDED',
  },
  SUPERSEDED: {},
  REJECTED: {
    RESUBMIT: 'INTERNAL_CHECKING',
  },
  WITHDRAWN: {},
};

@Injectable()
export class DrawingWorkflowService {
  transition(currentStatus: DrawingStatus, action: DrawingTransitionAction): DrawingStatus {
    const nextStatus = VALID_TRANSITIONS[currentStatus]?.[action];
    if (!nextStatus) {
      throw new BadRequestException(
        `Invalid drawing workflow transition: cannot perform ${action} from ${currentStatus}`,
      );
    }
    return nextStatus;
  }

  validateFileExtension(fileName: string): DrawingFileCapability {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    const capability = DRAWING_FILE_CAPABILITIES[ext];
    if (!capability) {
      throw new BadRequestException(
        `Unsupported drawing file extension ".${ext}". Supported: ${Object.keys(DRAWING_FILE_CAPABILITIES).join(', ')}`,
      );
    }
    return capability;
  }
}
