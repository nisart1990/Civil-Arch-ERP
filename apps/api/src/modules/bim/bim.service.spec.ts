import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { BimService } from './bim.service';

describe('BimService (AABB Clash Check, 5D Gate & Upload Limits)', () => {
  const service = new BimService();

  it('validates supported IFC/GLB/GLTF formats and 500MB limit', () => {
    expect(service.validateModelUpload('Tower-Structural.ifc', 45_000_000).ext).toBe('ifc');
    expect(() => service.validateModelUpload('model.rvt', 10_000)).toThrow(BadRequestException);
    expect(() => service.validateModelUpload('huge.ifc', 600 * 1024 * 1024)).toThrow(BadRequestException);
  });

  it('detects cross-discipline AABB hard clashes and clearance violations', () => {
    const clashes = service.detectAabbClashes(
      [
        {
          id: 'beam-1',
          name: 'Beam B-204',
          discipline: 'STRUCTURAL',
          min: { x: 0, y: 3, z: 0 },
          max: { x: 6, y: 3.6, z: 0.5 },
        },
        {
          id: 'duct-1',
          name: 'HVAC Duct D-12',
          discipline: 'MEP',
          min: { x: 2, y: 3.2, z: -1 },
          max: { x: 2.5, y: 3.5, z: 2 },
        },
        {
          id: 'pipe-2',
          name: 'Fire Pipe F-09',
          discipline: 'MEP',
          min: { x: 4, y: 2.97, z: 0 },
          max: { x: 4.1, y: 2.99, z: 1 },
        },
      ],
      0.05,
    );

    expect(clashes).toHaveLength(2);
    expect(clashes[0].clashType).toBe('CLASH_HARD');
    expect(clashes[1].clashType).toBe('CLASH_CLEARANCE');
  });

  it('blocks 5D financial cost calculation until estimator reviews model quantities', () => {
    expect(() => service.compute5dElementCost(82.5, 7877.1, false)).toThrow(BadRequestException);
    expect(service.compute5dElementCost(82.5, 7877.1, true)).toBe(649860.75);
  });
});
