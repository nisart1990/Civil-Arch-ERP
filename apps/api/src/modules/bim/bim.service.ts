import { BadRequestException, Injectable } from '@nestjs/common';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ElementBboxInput {
  id: string;
  name: string;
  discipline: string;
  min: Vec3;
  max: Vec3;
}

export interface AabbClashResult {
  elementAId: string;
  elementBId: string;
  clashType: 'CLASH_HARD' | 'CLASH_CLEARANCE';
  description: string;
}

const MAX_BIM_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
const SUPPORTED_BIM_EXTS = new Set(['ifc', 'glb', 'gltf']);

@Injectable()
export class BimService {
  validateModelUpload(fileName: string, fileSizeBytes: number): { ext: string } {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    if (!SUPPORTED_BIM_EXTS.has(ext)) {
      throw new BadRequestException(
        `Unsupported BIM viewer format ".${ext}". Supported formats: ${Array.from(SUPPORTED_BIM_EXTS).join(', ')}`,
      );
    }
    if (fileSizeBytes <= 0 || fileSizeBytes > MAX_BIM_FILE_BYTES) {
      throw new BadRequestException('BIM file size must be between 1 byte and 500 MB.');
    }
    return { ext };
  }

  /**
   * Axis-Aligned Bounding Box (AABB) hard-clash and clearance pre-check
   * across different disciplines. Full mesh-level clash detection requires
   * dedicated IFC geometry/BVH worker processing or BCF import.
   */
  detectAabbClashes(elements: ElementBboxInput[], clearanceMeters = 0.05): AabbClashResult[] {
    const clashes: AabbClashResult[] = [];
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const a = elements[i];
        const b = elements[j];
        if (a.discipline === b.discipline) continue;

        const hardOverlap =
          a.min.x < b.max.x && a.max.x > b.min.x &&
          a.min.y < b.max.y && a.max.y > b.min.y &&
          a.min.z < b.max.z && a.max.z > b.min.z;

        if (hardOverlap) {
          clashes.push({
            elementAId: a.id,
            elementBId: b.id,
            clashType: 'CLASH_HARD',
            description: `Hard AABB overlap between ${a.name} (${a.discipline}) and ${b.name} (${b.discipline})`,
          });
          continue;
        }

        const clearanceOverlap =
          a.min.x - clearanceMeters < b.max.x && a.max.x + clearanceMeters > b.min.x &&
          a.min.y - clearanceMeters < b.max.y && a.max.y + clearanceMeters > b.min.y &&
          a.min.z - clearanceMeters < b.max.z && a.max.z + clearanceMeters > b.min.z;

        if (clearanceOverlap) {
          clashes.push({
            elementAId: a.id,
            elementBId: b.id,
            clashType: 'CLASH_CLEARANCE',
            description: `Clearance (<${clearanceMeters}m) between ${a.name} and ${b.name}`,
          });
        }
      }
    }
    return clashes;
  }

  compute5dElementCost(derivedQty: number, boqRate: number, isQtyReviewedByEstimator: boolean) {
    if (!isQtyReviewedByEstimator) {
      throw new BadRequestException(
        'Model-derived quantities must be reviewed by a qualified estimator before financial use.',
      );
    }
    return Number((derivedQty * boqRate).toFixed(2));
  }
}
