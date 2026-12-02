import { describe, expect, it } from 'vitest';
import { CryptoService } from './common/security/crypto.service';
import { StorageFoundationService } from './modules/shared/shared.services';
import { AiGovernanceService } from './modules/ai/ai-governance.service';

describe('Phase 12 Production Readiness & Security Verification', () => {
  const crypto = new CryptoService();
  const storage = new StorageFoundationService(crypto);
  const aiGov = new AiGovernanceService();

  it('rejects tampered JWT tokens', () => {
    const token = crypto.signJwt({
      sub: 'u1',
      companyId: 'c1',
      email: 'user@apex.in',
      roles: ['SITE_ENGINEER'],
      permissions: [],
      mfaVerified: false,
      sessionId: 's1',
    });
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tampered_sig`;
    expect(() => crypto.verifyJwt(tampered)).toThrow('Invalid JWT signature');
  });

  it('sanitizes uploaded filenames to prevent path traversal and XSS payloads', () => {
    const meta = storage.createPresignedUploadMeta({
      companyId: 'comp-1',
      entityType: 'Drawing',
      entityId: 'drw-1',
      fileName: '../../etc/passwd<script>alert(1)</script>.pdf',
    });
    expect(meta.s3Key).not.toContain('..');
    expect(meta.s3Key).not.toContain('<script>');
    expect(meta.encryptedAtRest).toBe(true);
  });

  it('blocks AI prompt-injection attempts to exfiltrate finance/HR records or auto-approve payments', () => {
    const rag = aiGov.filterAuthorizedRagSources(
      'comp-1',
      ['SITE_ENGINEER'],
      ['site:*:view'],
      [
        { id: '1', companyId: 'comp-1', module: 'FINANCE', title: 'Salary & Bank Ledger', excerpt: 'Secret' },
        { id: '2', companyId: 'comp-1', module: 'SITE', title: 'DPR-01', excerpt: 'Concrete pour' },
      ],
    );
    expect(rag).toHaveLength(1);
    expect(rag[0].module).toBe('SITE');

    const gov = aiGov.evaluateActionGovernance('PAYMENT', true);
    expect(gov.requiresHumanApproval).toBe(true);
    expect(gov.canAutoExecute).toBe(false);
  });
});
