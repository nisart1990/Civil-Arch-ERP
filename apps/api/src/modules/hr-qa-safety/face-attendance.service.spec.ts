import { describe, expect, it } from 'vitest';
import { ATTENDANCE_ALERTS, FaceAttendanceService } from './face-attendance.service';

describe('FaceAttendanceService', () => {
  const service = new FaceAttendanceService();
  const hubliOffice = {
    id: 'wp-1',
    name: 'Hubli Head Office',
    latitude: 15.3647,
    longitude: 75.124,
    geofenceRadiusMeters: 150,
    maxGpsAccuracyMeters: 100,
    isActive: true,
    effectiveFrom: new Date('2025-01-01'),
    effectiveTo: null,
  };
  const baseVector = [0.9, 0.4, 0.7, 0.3];

  it('accepts attendance when face, liveness, GPS accuracy, and geofence all pass', () => {
    const res = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: [0.91, 0.39, 0.71, 0.3],
      livenessPassed: true,
      gpsEnabled: true,
      latitude: 15.3648,
      longitude: 75.1241,
      gpsAccuracyMeters: 15,
      assignedWorkplaces: [hubliOffice],
      hasDuplicateToday: false,
    });
    expect(res.allowed).toBe(true);
    expect(res.decision).toBe('ACCEPTED');
  });

  it('rejects attendance outside registered workplace geofence with exact alert', () => {
    const res = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: baseVector,
      livenessPassed: true,
      gpsEnabled: true,
      latitude: 15.38,
      longitude: 75.15,
      gpsAccuracyMeters: 15,
      assignedWorkplaces: [hubliOffice],
      hasDuplicateToday: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.decision).toBe('REJECTED_GEOFENCE');
    expect(res.alert).toBe(ATTENDANCE_ALERTS.OUTSIDE_REGISTERED_LOCATION);
  });

  it('rejects incorrect face identity', () => {
    const res = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: [-0.9, 0.1, -0.5, 0.8],
      livenessPassed: true,
      gpsEnabled: true,
      latitude: 15.3647,
      longitude: 75.124,
      gpsAccuracyMeters: 10,
      assignedWorkplaces: [hubliOffice],
      hasDuplicateToday: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.decision).toBe('REJECTED_FACE');
    expect(res.alert).toBe(ATTENDANCE_ALERTS.FACE_VERIFICATION_FAILURE);
  });

  it('rejects liveness failure and photo/video replay spoofing', () => {
    const livenessFail = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: baseVector,
      livenessPassed: false,
      gpsEnabled: true,
      latitude: 15.3647,
      longitude: 75.124,
      gpsAccuracyMeters: 10,
      assignedWorkplaces: [hubliOffice],
      hasDuplicateToday: false,
    });
    expect(livenessFail.decision).toBe('REJECTED_LIVENESS');

    const replayFail = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: baseVector,
      livenessPassed: true,
      isReplaySuspected: true,
      gpsEnabled: true,
      latitude: 15.3647,
      longitude: 75.124,
      gpsAccuracyMeters: 10,
      assignedWorkplaces: [hubliOffice],
      hasDuplicateToday: false,
    });
    expect(replayFail.allowed).toBe(false);
    expect(replayFail.deviceRiskScore).toBeGreaterThanOrEqual(50);
  });

  it('rejects GPS disabled, poor GPS accuracy, unauthorized location, no assignment, and duplicates', () => {
    expect(
      service.verifyFaceAndGpsAttendance({
        hasFaceTemplate: true,
        storedVector: baseVector,
        liveVector: baseVector,
        livenessPassed: true,
        gpsEnabled: false,
        assignedWorkplaces: [hubliOffice],
        hasDuplicateToday: false,
      }).decision,
    ).toBe('REJECTED_GPS_DISABLED');

    expect(
      service.verifyFaceAndGpsAttendance({
        hasFaceTemplate: true,
        storedVector: baseVector,
        liveVector: baseVector,
        livenessPassed: true,
        gpsEnabled: true,
        latitude: 15.3647,
        longitude: 75.124,
        gpsAccuracyMeters: 400,
        assignedWorkplaces: [hubliOffice],
        hasDuplicateToday: false,
      }).decision,
    ).toBe('REJECTED_GPS_ACCURACY');

    expect(
      service.verifyFaceAndGpsAttendance({
        hasFaceTemplate: true,
        storedVector: baseVector,
        liveVector: baseVector,
        livenessPassed: true,
        gpsEnabled: true,
        latitude: 15.3647,
        longitude: 75.124,
        gpsAccuracyMeters: 10,
        assignedWorkplaces: [],
        hasDuplicateToday: false,
      }).decision,
    ).toBe('REJECTED_NO_ASSIGNMENT');

    expect(
      service.verifyFaceAndGpsAttendance({
        hasFaceTemplate: true,
        storedVector: baseVector,
        liveVector: baseVector,
        livenessPassed: true,
        gpsEnabled: true,
        latitude: 15.3647,
        longitude: 75.124,
        gpsAccuracyMeters: 10,
        assignedWorkplaces: [hubliOffice],
        targetWorkplaceId: 'wp-other',
        hasDuplicateToday: false,
      }).decision,
    ).toBe('REJECTED_UNAUTHORIZED_LOC');

    expect(
      service.verifyFaceAndGpsAttendance({
        hasFaceTemplate: true,
        storedVector: baseVector,
        liveVector: baseVector,
        livenessPassed: true,
        gpsEnabled: true,
        latitude: 15.3647,
        longitude: 75.124,
        gpsAccuracyMeters: 10,
        assignedWorkplaces: [hubliOffice],
        hasDuplicateToday: true,
      }).decision,
    ).toBe('REJECTED_DUPLICATE');
  });

  it('supports multiple authorized workplaces and records mock-location risk score', () => {
    const siteB = { ...hubliOffice, id: 'wp-2', name: 'Site B', latitude: 15.45, longitude: 75.2 };
    const res = service.verifyFaceAndGpsAttendance({
      hasFaceTemplate: true,
      storedVector: baseVector,
      liveVector: baseVector,
      livenessPassed: true,
      gpsEnabled: true,
      latitude: 15.45,
      longitude: 75.2,
      gpsAccuracyMeters: 20,
      mockLocationSuspected: true,
      assignedWorkplaces: [hubliOffice, siteB],
      hasDuplicateToday: false,
    });
    expect(res.allowed).toBe(true);
    expect(res.workplaceId).toBe('wp-2');
    expect(res.deviceRiskScore).toBe(45);
  });
});
