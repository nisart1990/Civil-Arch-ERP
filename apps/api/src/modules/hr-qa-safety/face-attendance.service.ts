import { Injectable } from '@nestjs/common';

export const ATTENDANCE_ALERTS = {
  OUTSIDE_REGISTERED_LOCATION:
    'Attendance not marked. You are outside your registered workplace location. Please reach your authorized workplace and try again.',
  FACE_VERIFICATION_FAILURE:
    'Identity verification failed. Your face could not be verified. Please try again in adequate lighting or contact HR.',
  LIVENESS_FAILURE: 'Live face verification failed. Please complete the verification again.',
  GPS_DISABLED: 'Location services are disabled. Enable GPS/location permission to verify your workplace.',
  GPS_ACCURACY_FAILURE: 'Your location accuracy is insufficient. Move to an area with better GPS reception and try again.',
  UNAUTHORIZED_LOCATION:
    'This workplace is not authorized for your attendance. Contact HR if you have been assigned to a different location.',
  NO_WORKPLACE_ASSIGNMENT: 'No registered workplace has been assigned to your employee profile. Contact HR.',
  DUPLICATE_ATTENDANCE: 'Duplicate attendance transaction detected for this shift/action.',
} as const;

export interface WorkplaceCandidate {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  maxGpsAccuracyMeters: number;
  isActive: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

export interface FaceGpsVerificationInput {
  hasFaceTemplate: boolean;
  storedVector: number[];
  liveVector: number[];
  confidenceThreshold?: number;
  livenessPassed: boolean;
  isReplaySuspected?: boolean;
  gpsEnabled: boolean;
  latitude?: number;
  longitude?: number;
  gpsAccuracyMeters?: number;
  mockLocationSuspected?: boolean;
  assignedWorkplaces: WorkplaceCandidate[];
  targetWorkplaceId?: string;
  hasDuplicateToday: boolean;
  now?: Date;
}

@Injectable()
export class FaceAttendanceService {
  computeDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }

  computeTemplateSimilarity(a: number[], b: number[]): number {
    if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      magA += a[i] * a[i];
      magB += b[i] * b[i];
    }
    if (magA === 0 || magB === 0) return 0;
    return Number((dot / (Math.sqrt(magA) * Math.sqrt(magB))).toFixed(4));
  }

  /**
   * Mandatory server-side verification gate for AI Face Recognition + GPS Geofencing.
   * Rejects attendance if ANY mandatory check fails.
   */
  verifyFaceAndGpsAttendance(input: FaceGpsVerificationInput) {
    const now = input.now ?? new Date();
    const threshold = input.confidenceThreshold ?? 0.85;
    let deviceRiskScore = 0;
    if (input.mockLocationSuspected) deviceRiskScore += 45;
    if (input.isReplaySuspected) deviceRiskScore += 55;

    if (input.hasDuplicateToday) {
      return {
        allowed: false,
        decision: 'REJECTED_DUPLICATE',
        alert: ATTENDANCE_ALERTS.DUPLICATE_ATTENDANCE,
        deviceRiskScore,
      };
    }

    if (!input.livenessPassed || input.isReplaySuspected) {
      return {
        allowed: false,
        decision: 'REJECTED_LIVENESS',
        alert: ATTENDANCE_ALERTS.LIVENESS_FAILURE,
        deviceRiskScore,
      };
    }

    if (!input.hasFaceTemplate) {
      return {
        allowed: false,
        decision: 'REJECTED_FACE',
        alert: ATTENDANCE_ALERTS.FACE_VERIFICATION_FAILURE,
        deviceRiskScore,
      };
    }

    const faceConfidence = this.computeTemplateSimilarity(input.storedVector, input.liveVector);
    if (faceConfidence < threshold) {
      return {
        allowed: false,
        decision: 'REJECTED_FACE',
        alert: ATTENDANCE_ALERTS.FACE_VERIFICATION_FAILURE,
        faceConfidence,
        deviceRiskScore,
      };
    }

    if (!input.gpsEnabled || input.latitude === undefined || input.longitude === undefined) {
      return {
        allowed: false,
        decision: 'REJECTED_GPS_DISABLED',
        alert: ATTENDANCE_ALERTS.GPS_DISABLED,
        faceConfidence,
        deviceRiskScore,
      };
    }

    const activeAssigned = input.assignedWorkplaces.filter(
      (w) => w.isActive && w.effectiveFrom <= now && (!w.effectiveTo || w.effectiveTo >= now),
    );
    if (activeAssigned.length === 0) {
      return {
        allowed: false,
        decision: 'REJECTED_NO_ASSIGNMENT',
        alert: ATTENDANCE_ALERTS.NO_WORKPLACE_ASSIGNMENT,
        faceConfidence,
        deviceRiskScore,
      };
    }

    if (input.targetWorkplaceId && !activeAssigned.some((w) => w.id === input.targetWorkplaceId)) {
      return {
        allowed: false,
        decision: 'REJECTED_UNAUTHORIZED_LOC',
        alert: ATTENDANCE_ALERTS.UNAUTHORIZED_LOCATION,
        faceConfidence,
        deviceRiskScore,
      };
    }

    const candidates = input.targetWorkplaceId
      ? activeAssigned.filter((w) => w.id === input.targetWorkplaceId)
      : activeAssigned;

    // Check GPS accuracy against workplace max allowance
    const accuracy = input.gpsAccuracyMeters ?? 9999;
    const minMaxAccuracy = Math.max(...candidates.map((c) => c.maxGpsAccuracyMeters));
    if (accuracy > minMaxAccuracy) {
      return {
        allowed: false,
        decision: 'REJECTED_GPS_ACCURACY',
        alert: ATTENDANCE_ALERTS.GPS_ACCURACY_FAILURE,
        faceConfidence,
        gpsAccuracyMeters: accuracy,
        deviceRiskScore,
      };
    }

    // Find closest authorized workplace within geofence radius
    let bestMatch: { workplace: WorkplaceCandidate; distanceMeters: number } | null = null;
    let closestDistance = Infinity;
    for (const wp of candidates) {
      const dist = this.computeDistanceMeters(input.latitude, input.longitude, wp.latitude, wp.longitude);
      if (dist < closestDistance) closestDistance = dist;
      if (dist <= wp.geofenceRadiusMeters) {
        if (!bestMatch || dist < bestMatch.distanceMeters) {
          bestMatch = { workplace: wp, distanceMeters: dist };
        }
      }
    }

    if (!bestMatch) {
      return {
        allowed: false,
        decision: 'REJECTED_GEOFENCE',
        alert: ATTENDANCE_ALERTS.OUTSIDE_REGISTERED_LOCATION,
        faceConfidence,
        distanceMeters: closestDistance,
        gpsAccuracyMeters: accuracy,
        deviceRiskScore,
      };
    }

    return {
      allowed: true,
      decision: 'ACCEPTED',
      alert: null,
      workplaceId: bestMatch.workplace.id,
      workplaceName: bestMatch.workplace.name,
      distanceMeters: bestMatch.distanceMeters,
      faceConfidence,
      gpsAccuracyMeters: accuracy,
      deviceRiskScore,
    };
  }
}
