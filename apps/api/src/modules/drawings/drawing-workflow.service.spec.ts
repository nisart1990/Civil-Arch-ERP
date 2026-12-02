import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DrawingWorkflowService } from './drawing-workflow.service';

describe('DrawingWorkflowService', () => {
  const service = new DrawingWorkflowService();

  it('executes the complete approval lifecycle with revision loop', () => {
    let status = service.transition('DRAFT', 'SUBMIT_FOR_CHECK');
    expect(status).toBe('INTERNAL_CHECKING');

    status = service.transition(status, 'REQUEST_REVISION');
    expect(status).toBe('REVISION_REQUIRED');

    status = service.transition(status, 'RESUBMIT');
    expect(status).toBe('INTERNAL_CHECKING');

    status = service.transition(status, 'APPROVE');
    expect(status).toBe('APPROVED');

    status = service.transition(status, 'ISSUE');
    expect(status).toBe('ISSUED');

    status = service.transition(status, 'SUPERSEDE');
    expect(status).toBe('SUPERSEDED');
  });

  it('supports rejection, withdrawal, and blocks invalid transitions', () => {
    expect(service.transition('DRAFT', 'WITHDRAW')).toBe('WITHDRAWN');
    expect(service.transition('INTERNAL_CHECKING', 'REJECT')).toBe('REJECTED');
    expect(service.transition('REJECTED', 'RESUBMIT')).toBe('INTERNAL_CHECKING');
    expect(() => service.transition('DRAFT', 'ISSUE')).toThrow(BadRequestException);
    expect(() => service.transition('WITHDRAWN', 'RESUBMIT')).toThrow(BadRequestException);
  });

  it('validates file capabilities and separates native CAD/BIM from browser previews', () => {
    const pdf = service.validateFileExtension('A-101-Floor-Plan.pdf');
    expect(pdf.previewMode).toBe('BROWSER_2D');
    expect(pdf.nativeEditingSupported).toBe(false);

    const dwg = service.validateFileExtension('S-204-Beam-Layout.dwg');
    expect(dwg.previewMode).toBe('SOURCE_ONLY_REQUIRES_PREVIEW');
    expect(dwg.nativeEditingSupported).toBe(false);

    const rvt = service.validateFileExtension('Tower-Core.rvt');
    expect(rvt.previewMode).toBe('SOURCE_ONLY_REQUIRES_PREVIEW');

    const glb = service.validateFileExtension('Lobby-Facade.glb');
    expect(glb.previewMode).toBe('WEBGL_3D');

    expect(() => service.validateFileExtension('malware.exe')).toThrow(BadRequestException);
  });
});
