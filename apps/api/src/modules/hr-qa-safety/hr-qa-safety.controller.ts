import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { HR_ATTENDANCE_PERMISSION_KEYS } from '@erp/shared-types';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/security/crypto.service';
import { AiGovernanceService } from '../ai/ai-governance.service';
import { AuditService, NotificationService, NumberingService } from '../shared/shared.services';
import { FaceAttendanceService } from './face-attendance.service';
import { HrQaSafetyService } from './hr-qa-safety.service';

@ApiTags('HRMS, Payroll, Face Attendance, Quality & Safety')
@ApiBearerAuth()
@Controller()
export class HrQaSafetyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: HrQaSafetyService,
    private readonly faceAttendance: FaceAttendanceService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly notifications: NotificationService,
    private readonly aiGovernance: AiGovernanceService,
  ) {}

  @Get('hr/employees')
  @RequirePermissions('hr:*:view')
  async listEmployees(@Req() req: AuthenticatedRequest) {
    const canSeeSalary =
      req.user!.roles.includes('SUPER_ADMIN') ||
      req.user!.roles.includes('COMPANY_ADMIN') ||
      req.user!.roles.includes('HR_MANAGER') ||
      req.user!.roles.includes('ACCOUNTANT');

    const employees = await this.prisma.raw.employee.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
      orderBy: { empCode: 'asc' },
    });

    return {
      success: true,
      data: employees.map((e) => ({
        ...e,
        salaryStructureJson: canSeeSalary ? e.salaryStructureJson : null,
        bankDetailsEnc: canSeeSalary && e.bankDetailsEnc ? '[RESTRICTED_ENCRYPTED]' : null,
      })),
    };
  }

  @Patch('hr/attendance/:id/correct')
  @RequirePermissions('hr:*:edit')
  async correctAttendance(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { status: string; regularHours: number; overtimeHours: number; correctionReason: string },
  ) {
    const record = await this.prisma.raw.employeeAttendance.updateMany({
      where: { id, companyId: req.user!.companyId },
      data: {
        status: body.status,
        regularHours: body.regularHours,
        overtimeHours: body.overtimeHours,
        isCorrected: true,
        correctionReason: body.correctionReason,
        correctedById: req.user!.sub,
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'ATTENDANCE_CORRECTED',
      entityType: 'EmployeeAttendance',
      entityId: id,
      diffJson: { reason: body.correctionReason },
    });

    return { success: true, data: record };
  }

  @Get('hr/payroll/runs')
  @RequirePermissions('hr:*:view')
  async listPayrollRuns(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.payrollRun.findMany({
      where: { companyId: req.user!.companyId },
      include: { payslips: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('qa/inspections')
  async listQualityInspections(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.qualityInspection.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('qa/ncrs')
  async listNcrs(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.nonConformanceReport.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('safety/permits')
  async listSafetyPermits(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.safetyPermit.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('safety/incidents')
  async listSafetyIncidents(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.safetyIncident.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('hr/payroll/run')
  @RequirePermissions('hr:*:create')
  async runEmployeePayroll(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      payPeriodLabel: string;
      items: { employeeId: string; basicPay: number; allowances: number; reimbursements: number; overtimePay: number; tdsAmount?: number }[];
    },
  ) {
    const payrollNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PAYROLL');
    const calculated = body.items.map((item) => ({
      ...item,
      calc: this.service.calculateEmployeePayslip(item),
    }));

    const grossTotal = calculated.reduce((s, c) => s + c.calc.gross, 0);
    const deductionsTotal = calculated.reduce((s, c) => s + c.calc.totalDeductions, 0);
    const netPayableTotal = calculated.reduce((s, c) => s + c.calc.netPay, 0);

    const run = await this.prisma.raw.payrollRun.create({
      data: {
        companyId: req.user!.companyId,
        payrollNumber,
        payPeriodLabel: body.payPeriodLabel,
        runType: 'EMPLOYEE_PAYROLL',
        grossTotal,
        deductionsTotal,
        netPayableTotal,
        status: 'CALCULATED',
        payslips: {
          create: calculated.map((c) => ({
            employeeId: c.employeeId,
            basicPay: c.basicPay,
            allowances: c.allowances,
            reimbursements: c.reimbursements,
            overtimePay: c.overtimePay,
            pfDeduction: c.calc.pfDeduction,
            esiDeduction: c.calc.esiDeduction,
            tdsDeduction: c.calc.tdsDeduction,
            netPay: c.calc.netPay,
          })),
        },
      },
      include: { payslips: true },
    });

    return { success: true, data: run };
  }

  @Post('qa/inspections')
  async createInspection(
    @Req() req: AuthenticatedRequest,
    @Body() body: { projectId: string; inspectionType: string; title: string; testCertificateRef?: string },
  ) {
    const inspectionNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'ITP');
    const data = await this.prisma.raw.qualityInspection.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        inspectionNumber,
        inspectionType: body.inspectionType,
        title: body.title,
        testCertificateRef: body.testCertificateRef,
        status: 'SUBMITTED',
      },
    });
    return { success: true, data };
  }

  @Post('safety/permits')
  async createSafetyPermit(
    @Req() req: AuthenticatedRequest,
    @Body() body: { projectId: string; permitType: string; riskAssessmentRef?: string },
  ) {
    const permitNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PTW');
    const now = new Date();
    const data = await this.prisma.raw.safetyPermit.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        permitNumber,
        permitType: body.permitType,
        riskAssessmentRef: body.riskAssessmentRef,
        validFrom: now,
        validTo: new Date(now.getTime() + 10 * 3600 * 1000),
        issuedById: req.user!.sub,
      },
    });
    return { success: true, data };
  }

  @Post('compliance/records')
  async createComplianceRecord(
    @Req() req: AuthenticatedRequest,
    @Body() body: { category: string; title: string; referenceNo: string; ownerName: string; expiryDate?: string },
  ) {
    const data = await this.prisma.raw.complianceRecord.create({
      data: {
        companyId: req.user!.companyId,
        category: body.category,
        title: body.title,
        referenceNo: body.referenceNo,
        ownerName: body.ownerName,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      },
    });
    return { success: true, data };
  }

  @Post('qa/inspections/:id/certify')
  @RequirePermissions('quality:*:approve')
  async certifyQualityInspection(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { result: 'PASS' | 'FAIL'; isAiActor?: boolean },
  ) {
    this.service.assertHumanSpecialistCertification(req.user!.sub, Boolean(body.isAiActor));
    const insp = await this.prisma.raw.qualityInspection.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!insp) throw new NotFoundException('Inspection not found');

    const updated = await this.prisma.raw.qualityInspection.update({
      where: { id: insp.id },
      data: {
        result: body.result,
        status: body.result === 'PASS' ? 'CERTIFIED' : 'REJECTED',
        certifiedByHumanId: req.user!.sub,
      },
    });
    return { success: true, data: updated };
  }

  @Post('safety/permits/:id/approve')
  @RequirePermissions('safety:*:approve')
  async approveSafetyPermit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { isAiActor?: boolean },
  ) {
    this.service.assertHumanSpecialistCertification(req.user!.sub, Boolean(body.isAiActor));
    const permit = await this.prisma.raw.safetyPermit.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!permit) throw new NotFoundException('Safety permit not found');

    const updated = await this.prisma.raw.safetyPermit.update({
      where: { id: permit.id },
      data: { status: 'ACTIVE', approvedByHumanId: req.user!.sub },
    });
    return { success: true, data: updated };
  }

  @Get('compliance/records')
  async listCompliance(@Req() req: AuthenticatedRequest) {
    const records = await this.prisma.raw.complianceRecord.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { expiryDate: 'asc' },
    });
    return { success: true, data: records };
  }

  // =========================================================================
  // EMPLOYEE MASTER & LIFECYCLE + SELF-SERVICE (ESS)
  // =========================================================================

  @Post('hr/employees')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.EMPLOYEE_MANAGE)
  async createEmployee(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      fullName: string;
      email: string;
      phone?: string;
      departmentId?: string;
      designation: string;
      employmentType?: string;
      joiningDate: string;
      basicPay?: number;
      allowances?: number;
      bankDetailsPlain?: string;
      userId?: string;
    },
  ) {
    const empCode = await this.numbering.nextDocumentNumber(req.user!.companyId, 'EMP');
    const emp = await this.prisma.raw.employee.create({
      data: {
        companyId: req.user!.companyId,
        userId: body.userId,
        empCode,
        fullName: body.fullName,
        email: body.email,
        phone: body.phone,
        departmentId: body.departmentId,
        designation: body.designation,
        employmentType: body.employmentType ?? 'PERMANENT',
        joiningDate: new Date(body.joiningDate),
        salaryStructureJson: {
          basicPay: body.basicPay ?? 35000,
          allowances: body.allowances ?? 15000,
        },
        bankDetailsEnc: body.bankDetailsPlain ? this.crypto.encryptSecret(body.bankDetailsPlain) : undefined,
      },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'EMPLOYEE_REGISTERED',
      entityType: 'Employee',
      entityId: emp.id,
    });
    return { success: true, data: { ...emp, bankDetailsEnc: emp.bankDetailsEnc ? '[RESTRICTED_ENCRYPTED]' : null } };
  }

  @Get('hr/ess/me')
  async getMyEssProfile(@Req() req: AuthenticatedRequest) {
    const emp = await this.prisma.raw.employee.findFirst({
      where: {
        companyId: req.user!.companyId,
        OR: [{ userId: req.user!.sub }, { email: req.user!.email }],
      },
      include: {
        attendance: { orderBy: { attendanceDate: 'desc' }, take: 30 },
        leaves: { orderBy: { startDate: 'desc' }, take: 15 },
        payslips: { include: { payrollRun: true }, take: 12 },
      },
    });
    return {
      success: true,
      data: emp ? { ...emp, bankDetailsEnc: emp.bankDetailsEnc ? '[RESTRICTED_ENCRYPTED]' : null } : null,
    };
  }

  @Get('hr/leaves')
  async listLeaves(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.leaveRequest.findMany({
      where: { companyId: req.user!.companyId },
      include: { employee: { select: { empCode: true, fullName: true } } },
      orderBy: { startDate: 'desc' },
    });
    return { success: true, data };
  }

  @Post('hr/leaves')
  async applyLeave(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; leaveType: string; startDate: string; endDate: string; days: number },
  ) {
    const leave = await this.prisma.raw.leaveRequest.create({
      data: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        leaveType: body.leaveType,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        days: body.days,
      },
    });
    return { success: true, data: leave };
  }

  @Post('hr/leaves/:id/approve')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.EMPLOYEE_MANAGE)
  async approveLeave(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: { status: 'APPROVED' | 'REJECTED' }) {
    const res = await this.prisma.raw.leaveRequest.updateMany({
      where: { id, companyId: req.user!.companyId },
      data: { status: body.status, approvedById: req.user!.sub },
    });
    return { success: true, data: res };
  }

  // =========================================================================
  // AI FACE RECOGNITION + GPS GEOFENCING ATTENDANCE
  // =========================================================================

  @Get('hr/workplaces')
  async listWorkplaces(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.workplaceLocation.findMany({
      where: { companyId: req.user!.companyId },
      include: { assignments: true },
    });
    return { success: true, data };
  }

  @Post('hr/workplaces')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.WORKPLACE_MANAGE)
  async createWorkplace(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      name: string;
      locationType: string;
      address?: string;
      latitude: number;
      longitude: number;
      geofenceRadiusMeters?: number;
      maxGpsAccuracyMeters?: number;
      branchId?: string;
      projectId?: string;
    },
  ) {
    const wp = await this.prisma.raw.workplaceLocation.create({
      data: {
        companyId: req.user!.companyId,
        name: body.name,
        locationType: body.locationType,
        address: body.address,
        latitude: body.latitude,
        longitude: body.longitude,
        geofenceRadiusMeters: body.geofenceRadiusMeters ?? 150,
        maxGpsAccuracyMeters: body.maxGpsAccuracyMeters ?? 100,
        branchId: body.branchId,
        projectId: body.projectId,
      },
    });
    return { success: true, data: wp };
  }

  @Post('hr/workplaces/assign')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.WORKPLACE_MANAGE)
  async assignEmployeeWorkplace(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; workplaceId: string; isTemporary?: boolean; validTo?: string },
  ) {
    const assignment = await this.prisma.raw.employeeWorkplaceAssignment.upsert({
      where: { employeeId_workplaceId: { employeeId: body.employeeId, workplaceId: body.workplaceId } },
      update: {
        isTemporary: body.isTemporary ?? false,
        validTo: body.validTo ? new Date(body.validTo) : null,
        isActive: true,
      },
      create: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        workplaceId: body.workplaceId,
        isTemporary: body.isTemporary ?? false,
        validTo: body.validTo ? new Date(body.validTo) : null,
      },
    });
    return { success: true, data: assignment };
  }

  @Get('hr/face/status/:employeeId')
  async getFaceEnrollmentStatus(@Req() req: AuthenticatedRequest, @Param('employeeId') employeeId: string) {
    const tpl = await this.prisma.raw.employeeFaceTemplate.findFirst({
      where: { companyId: req.user!.companyId, employeeId, isActive: true },
      select: { id: true, anglesCaptured: true, consentSigned: true, updatedAt: true },
    });
    return { success: true, data: { enrolled: Boolean(tpl), ...(tpl ?? {}) } };
  }

  @Post('hr/face/enroll')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.FACE_REGISTER)
  async enrollEmployeeFace(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; faceVector: number[]; anglesCaptured?: number; qualityScore?: number; consentSigned: boolean },
  ) {
    if (!body.consentSigned) {
      throw new BadRequestException('Biometric consent must be signed prior to face template enrollment.');
    }
    if (!Array.isArray(body.faceVector) || body.faceVector.length < 4) {
      throw new BadRequestException('Valid face feature vector is required.');
    }
    const serialized = JSON.stringify(body.faceVector);
    const templateEncrypted = this.crypto.encryptSecret(serialized);
    const templateHash = this.crypto.sha256(serialized);

    const record = await this.prisma.raw.employeeFaceTemplate.upsert({
      where: { employeeId: body.employeeId },
      update: {
        templateEncrypted,
        templateHash,
        anglesCaptured: body.anglesCaptured ?? 3,
        qualityScore: body.qualityScore ?? 0.95,
        consentSigned: true,
        consentAt: new Date(),
        enrolledById: req.user!.sub,
        isActive: true,
      },
      create: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        templateEncrypted,
        templateHash,
        anglesCaptured: body.anglesCaptured ?? 3,
        qualityScore: body.qualityScore ?? 0.95,
        consentSigned: true,
        enrolledById: req.user!.sub,
      },
    });

    await this.prisma.raw.faceVerificationAttempt.create({
      data: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        attemptType: 'ENROLLMENT',
        decision: 'ACCEPTED',
        livenessPassed: true,
        faceConfidence: body.qualityScore ?? 0.95,
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'FACE_TEMPLATE_ENROLLED',
      entityType: 'EmployeeFaceTemplate',
      entityId: record.id,
    });

    return {
      success: true,
      data: { id: record.id, employeeId: record.employeeId, anglesCaptured: record.anglesCaptured, consentSigned: true },
    };
  }

  @Post('hr/attendance/check-in')
  async checkInWithFaceAndGps(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      employeeId: string;
      faceVector: number[];
      livenessPassed: boolean;
      isReplaySuspected?: boolean;
      gpsEnabled: boolean;
      latitude?: number;
      longitude?: number;
      gpsAccuracyMeters?: number;
      mockLocationSuspected?: boolean;
      targetWorkplaceId?: string;
    },
  ) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart.getTime() + 86400000);

    const [template, assignments, existingToday] = await Promise.all([
      this.prisma.raw.employeeFaceTemplate.findFirst({
        where: { companyId: req.user!.companyId, employeeId: body.employeeId, isActive: true },
      }),
      this.prisma.raw.employeeWorkplaceAssignment.findMany({
        where: { companyId: req.user!.companyId, employeeId: body.employeeId, isActive: true },
        include: { workplace: true },
      }),
      this.prisma.raw.employeeAttendance.findFirst({
        where: {
          companyId: req.user!.companyId,
          employeeId: body.employeeId,
          attendanceDate: { gte: todayStart, lt: todayEnd },
        },
      }),
    ]);

    const storedVector: number[] = template ? JSON.parse(this.crypto.decryptSecret(template.templateEncrypted)) : [];
    const result = this.faceAttendance.verifyFaceAndGpsAttendance({
      hasFaceTemplate: Boolean(template),
      storedVector,
      liveVector: body.faceVector ?? [],
      livenessPassed: body.livenessPassed,
      isReplaySuspected: body.isReplaySuspected,
      gpsEnabled: body.gpsEnabled,
      latitude: body.latitude,
      longitude: body.longitude,
      gpsAccuracyMeters: body.gpsAccuracyMeters,
      mockLocationSuspected: body.mockLocationSuspected,
      assignedWorkplaces: assignments.map((a) => ({
        id: a.workplace.id,
        name: a.workplace.name,
        latitude: Number(a.workplace.latitude),
        longitude: Number(a.workplace.longitude),
        geofenceRadiusMeters: a.workplace.geofenceRadiusMeters,
        maxGpsAccuracyMeters: a.workplace.maxGpsAccuracyMeters,
        isActive: a.workplace.isActive,
        effectiveFrom: a.validFrom,
        effectiveTo: a.validTo,
      })),
      targetWorkplaceId: body.targetWorkplaceId,
      hasDuplicateToday: Boolean(existingToday?.checkInTime),
    });

    await this.prisma.raw.faceVerificationAttempt.create({
      data: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        workplaceId: result.workplaceId ?? body.targetWorkplaceId,
        attemptType: 'CHECK_IN',
        decision: result.decision,
        faceConfidence: result.faceConfidence,
        livenessPassed: body.livenessPassed,
        distanceMeters: result.distanceMeters,
        gpsAccuracyMeters: result.gpsAccuracyMeters,
        deviceRiskScore: result.deviceRiskScore,
        failureAlert: result.alert,
      },
    });

    if (!result.allowed) {
      await this.audit.log({
        companyId: req.user!.companyId,
        actorId: req.user!.sub,
        action: `ATTENDANCE_${result.decision}`,
        entityType: 'Employee',
        entityId: body.employeeId,
        diffJson: { alert: result.alert, distanceMeters: result.distanceMeters },
      });
      throw new BadRequestException(result.alert);
    }

    const now = new Date();
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 30);
    const attendance = await this.prisma.raw.employeeAttendance.create({
      data: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        workplaceId: result.workplaceId,
        attendanceDate: todayStart,
        checkInTime: now,
        status: 'PRESENT',
        verificationMethod: 'FACE_GPS',
        faceConfidence: result.faceConfidence,
        livenessPassed: true,
        latitude: body.latitude,
        longitude: body.longitude,
        gpsAccuracyMeters: body.gpsAccuracyMeters,
        deviceRiskScore: result.deviceRiskScore,
        isLate,
      },
    });

    return { success: true, data: { attendance, verification: result } };
  }

  @Post('hr/attendance/check-out')
  async checkOutWithFaceAndGps(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      employeeId: string;
      faceVector: number[];
      livenessPassed: boolean;
      gpsEnabled: boolean;
      latitude?: number;
      longitude?: number;
      gpsAccuracyMeters?: number;
    },
  ) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart.getTime() + 86400000);

    const [template, assignments, existing] = await Promise.all([
      this.prisma.raw.employeeFaceTemplate.findFirst({
        where: { companyId: req.user!.companyId, employeeId: body.employeeId, isActive: true },
      }),
      this.prisma.raw.employeeWorkplaceAssignment.findMany({
        where: { companyId: req.user!.companyId, employeeId: body.employeeId, isActive: true },
        include: { workplace: true },
      }),
      this.prisma.raw.employeeAttendance.findFirst({
        where: { companyId: req.user!.companyId, employeeId: body.employeeId, attendanceDate: { gte: todayStart, lt: todayEnd } },
      }),
    ]);

    if (!existing) throw new BadRequestException('No active check-in found for today.');

    const storedVector: number[] = template ? JSON.parse(this.crypto.decryptSecret(template.templateEncrypted)) : [];
    const result = this.faceAttendance.verifyFaceAndGpsAttendance({
      hasFaceTemplate: Boolean(template),
      storedVector,
      liveVector: body.faceVector ?? [],
      livenessPassed: body.livenessPassed,
      gpsEnabled: body.gpsEnabled,
      latitude: body.latitude,
      longitude: body.longitude,
      gpsAccuracyMeters: body.gpsAccuracyMeters,
      assignedWorkplaces: assignments.map((a) => ({
        id: a.workplace.id,
        name: a.workplace.name,
        latitude: Number(a.workplace.latitude),
        longitude: Number(a.workplace.longitude),
        geofenceRadiusMeters: a.workplace.geofenceRadiusMeters,
        maxGpsAccuracyMeters: a.workplace.maxGpsAccuracyMeters,
        isActive: a.workplace.isActive,
        effectiveFrom: a.validFrom,
        effectiveTo: a.validTo,
      })),
      hasDuplicateToday: Boolean(existing.checkOutTime),
    });

    if (!result.allowed) throw new BadRequestException(result.alert);

    const now = new Date();
    const hoursWorked = existing.checkInTime
      ? Number(((now.getTime() - existing.checkInTime.getTime()) / 3600000).toFixed(2))
      : 8;
    const regularHours = Math.min(8, hoursWorked);
    const overtimeHours = Math.max(0, Number((hoursWorked - 8).toFixed(2)));

    const updated = await this.prisma.raw.employeeAttendance.update({
      where: { id: existing.id },
      data: {
        checkOutTime: now,
        regularHours,
        overtimeHours,
        halfDay: hoursWorked < 4,
      },
    });
    return { success: true, data: updated };
  }

  @Get('hr/attendance/dashboard')
  async getAttendanceDashboard(@Req() req: AuthenticatedRequest) {
    const [records, attempts, exceptions] = await Promise.all([
      this.prisma.raw.employeeAttendance.findMany({
        where: { companyId: req.user!.companyId },
        include: { employee: { select: { empCode: true, fullName: true, departmentId: true } } },
        orderBy: { attendanceDate: 'desc' },
        take: 100,
      }),
      this.prisma.raw.faceVerificationAttempt.findMany({
        where: { companyId: req.user!.companyId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.raw.attendanceExceptionRequest.findMany({
        where: { companyId: req.user!.companyId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      success: true,
      data: {
        records,
        attempts,
        exceptions,
        summary: {
          presentCount: records.filter((r) => r.status === 'PRESENT').length,
          lateArrivals: records.filter((r) => r.isLate).length,
          failedFaceAttempts: attempts.filter((a) => a.decision === 'REJECTED_FACE' || a.decision === 'REJECTED_LIVENESS').length,
          outsideGeofenceAttempts: attempts.filter((a) => a.decision === 'REJECTED_GEOFENCE').length,
          pendingExceptions: exceptions.filter((e) => e.status === 'PENDING').length,
        },
      },
    };
  }

  @Post('hr/attendance/exceptions')
  async submitAttendanceException(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; requestDate: string; reasonType: string; reasonDetail: string; evidenceUrl?: string },
  ) {
    const exc = await this.prisma.raw.attendanceExceptionRequest.create({
      data: {
        companyId: req.user!.companyId,
        employeeId: body.employeeId,
        requestDate: new Date(body.requestDate),
        reasonType: body.reasonType,
        reasonDetail: body.reasonDetail,
        evidenceUrl: body.evidenceUrl,
      },
    });
    return { success: true, data: exc };
  }

  @Post('hr/attendance/exceptions/:id/review')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.ATTENDANCE_MANAGE)
  async reviewAttendanceException(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED' },
  ) {
    const exc = await this.prisma.raw.attendanceExceptionRequest.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!exc) throw new NotFoundException('Attendance exception request not found');

    const updated = await this.prisma.raw.attendanceExceptionRequest.update({
      where: { id: exc.id },
      data: { status: body.status, reviewedById: req.user!.sub, reviewedAt: new Date() },
    });

    if (body.status === 'APPROVED') {
      await this.prisma.raw.employeeAttendance.create({
        data: {
          companyId: req.user!.companyId,
          employeeId: exc.employeeId,
          attendanceDate: exc.requestDate,
          status: 'PRESENT',
          verificationMethod: 'MANUAL_CORRECTION',
          isCorrected: true,
          correctionReason: `${exc.reasonType}: ${exc.reasonDetail}`,
          correctedById: req.user!.sub,
        },
      });
    }
    return { success: true, data: updated };
  }

  // =========================================================================
  // STATUTORY CONFIG, PAYROLL APPROVAL/LOCKING & ACCOUNTING INTEGRATION
  // =========================================================================

  @Get('hr/statutory-rules')
  async listStatutoryRules(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.statutoryRuleConfig.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
    });
    return { success: true, data };
  }

  @Post('hr/statutory-rules')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.PAYROLL_PROCESS)
  async upsertStatutoryRule(
    @Req() req: AuthenticatedRequest,
    @Body() body: { ruleCode: string; jurisdiction?: string; ratePercent: number; wageCeiling?: number; fixedAmount?: number },
  ) {
    const rule = await this.prisma.raw.statutoryRuleConfig.create({
      data: {
        companyId: req.user!.companyId,
        ruleCode: body.ruleCode,
        jurisdiction: body.jurisdiction ?? 'INDIA',
        ratePercent: body.ratePercent,
        wageCeiling: body.wageCeiling ?? 0,
        fixedAmount: body.fixedAmount ?? 0,
        effectiveFrom: new Date(),
      },
    });
    return { success: true, data: rule };
  }

  @Post('hr/payroll/:id/approve')
  @RequirePermissions(HR_ATTENDANCE_PERMISSION_KEYS.PAYROLL_APPROVE)
  async approveAndLockPayroll(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const run = await this.prisma.raw.payrollRun.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.isLocked) return { success: true, data: run };

    const updated = await this.prisma.raw.payrollRun.update({
      where: { id: run.id },
      data: {
        status: 'LOCKED',
        approvedById: req.user!.sub,
        isLocked: true,
        lockedById: req.user!.sub,
        lockedAt: new Date(),
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'PAYROLL_APPROVED_AND_LOCKED',
      entityType: 'PayrollRun',
      entityId: run.id,
    });

    return { success: true, data: updated };
  }

  @Post('hr/ai/run')
  async runHrOrAttendanceAi(
    @Req() req: AuthenticatedRequest,
    @Body() body: { agent: 'HR_WORKFORCE_AI' | 'ATTENDANCE_SECURITY_AI' },
  ) {
    const governance = this.aiGovernance.evaluateActionGovernance('PAYROLL_RELEASE', false);
    if (body.agent === 'ATTENDANCE_SECURITY_AI') {
      const suspicious = await this.prisma.raw.faceVerificationAttempt.findMany({
        where: { companyId: req.user!.companyId, decision: { not: 'ACCEPTED' } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      return {
        success: true,
        data: {
          agent: body.agent,
          governance,
          summary: `Detected ${suspicious.length} failed/suspicious face or GPS verification attempts.`,
          suspicious,
        },
      };
    }

    const [empCount, pendingLeaves] = await Promise.all([
      this.prisma.raw.employee.count({ where: { companyId: req.user!.companyId, isActive: true } }),
      this.prisma.raw.leaveRequest.count({ where: { companyId: req.user!.companyId, status: 'PENDING' } }),
    ]);
    return {
      success: true,
      data: {
        agent: body.agent,
        governance,
        summary: `Active workforce: ${empCount}. Pending leave approvals: ${pendingLeaves}. Payroll release requires authorized human sign-off.`,
      },
    };
  }
}
