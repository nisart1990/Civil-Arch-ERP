export type RoleCode =
  | 'SUPER_ADMIN'
  | 'COMPANY_ADMIN'
  | 'MANAGING_DIRECTOR'
  | 'PROJECT_DIRECTOR'
  | 'PROJECT_MANAGER'
  | 'ARCHITECT'
  | 'CIVIL_ENGINEER'
  | 'STRUCTURAL_ENGINEER'
  | 'MEP_ENGINEER'
  | 'QUANTITY_SURVEYOR'
  | 'SITE_ENGINEER'
  | 'SITE_SUPERVISOR'
  | 'PROCUREMENT_MANAGER'
  | 'STORE_MANAGER'
  | 'ACCOUNTANT'
  | 'HR_MANAGER'
  | 'QUALITY_MANAGER'
  | 'SAFETY_OFFICER'
  | 'CLIENT'
  | 'CONSULTANT'
  | 'CONTRACTOR';

export type PermissionAction =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'DELETE'
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'POST'
  | 'EXPORT'
  | 'CONFIGURE'
  | 'MANAGE_PERMISSIONS';

export type AccessScopeType = 'COMPANY' | 'BRANCH' | 'DEPARTMENT' | 'PROJECT';

export interface RoleDefinition {
  code: RoleCode;
  label: string;
  description: string;
  isPrivileged?: boolean;
}

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'VIEW',
  'CREATE',
  'EDIT',
  'DELETE',
  'SUBMIT',
  'APPROVE',
  'REJECT',
  'POST',
  'EXPORT',
  'CONFIGURE',
  'MANAGE_PERMISSIONS',
];

export const PERMISSION_MODULES = [
  'COMPANY',
  'BRANCH',
  'DEPARTMENT',
  'USER',
  'ROLE',
  'PROJECT',
  'BOQ',
  'DRAWING',
  'SITE',
  'PROCUREMENT',
  'INVENTORY',
  'FINANCE',
  'GST',
  'HR',
  'QUALITY',
  'SAFETY',
  'AUDIT',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export const SYSTEM_ROLES: RoleDefinition[] = [
  { code: 'SUPER_ADMIN', label: 'Super Admin', description: 'Platform-wide governance and tenant provisioning', isPrivileged: true },
  { code: 'COMPANY_ADMIN', label: 'Company Admin', description: 'Company settings, branches, users, and RBAC administration', isPrivileged: true },
  { code: 'MANAGING_DIRECTOR', label: 'Managing Director', description: 'Executive portfolio, P&L, and final approvals', isPrivileged: true },
  { code: 'PROJECT_DIRECTOR', label: 'Project Director', description: 'Multi-project oversight and capital approvals', isPrivileged: true },
  { code: 'PROJECT_MANAGER', label: 'Project Manager', description: 'WBS, schedule, RA billing, and site coordination' },
  { code: 'ARCHITECT', label: 'Architect', description: 'Design stages, CAD/BIM, RFIs, and GFC releases' },
  { code: 'CIVIL_ENGINEER', label: 'Civil Engineer', description: 'Civil execution, drawings, and technical submittals' },
  { code: 'STRUCTURAL_ENGINEER', label: 'Structural Engineer', description: 'Structural design, reinforcement drawings, and RFIs' },
  { code: 'MEP_ENGINEER', label: 'MEP Engineer', description: 'Mechanical, electrical, and plumbing coordination' },
  { code: 'QUANTITY_SURVEYOR', label: 'Quantity Surveyor', description: 'BOQ, rate analysis, tenders, and measurements' },
  { code: 'SITE_ENGINEER', label: 'Site Engineer', description: 'DPR, labour muster, material indents, and snag lists' },
  { code: 'SITE_SUPERVISOR', label: 'Site Supervisor', description: 'Daily gang supervision, attendance, and permits' },
  { code: 'PROCUREMENT_MANAGER', label: 'Procurement Manager', description: 'Vendors, RFQs, comparative statements, and POs' },
  { code: 'STORE_MANAGER', label: 'Store Manager', description: 'GRNs, material issues, and site store inventory' },
  { code: 'ACCOUNTANT', label: 'Accountant', description: 'General ledger, AP/AR, GST/TDS, and payroll posting', isPrivileged: true },
  { code: 'HR_MANAGER', label: 'HR Manager', description: 'Employee master, attendance, and payroll runs' },
  { code: 'QUALITY_MANAGER', label: 'Quality Manager', description: 'ITP checklists, lab tests, and NCR closures' },
  { code: 'SAFETY_OFFICER', label: 'Safety Officer', description: 'PTW, toolbox talks, PPE, and incident reporting' },
  { code: 'CLIENT', label: 'Client', description: 'External client portal for milestones, drawings, and bills' },
  { code: 'CONSULTANT', label: 'Consultant', description: 'External PMC/design consultant portal access' },
  { code: 'CONTRACTOR', label: 'Contractor', description: 'Subcontractor portal for work orders and RA bills' },
];

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: Record<string, unknown>;
  error?: {
    code: string;
    message: string;
    details?: unknown[];
  };
  correlationId?: string;
}


export const DRAWING_DISCIPLINES = [
  'ARCHITECTURAL',
  'STRUCTURAL',
  'CIVIL',
  'ELECTRICAL',
  'PLUMBING',
  'HVAC',
  'FIRE_PROTECTION',
  'LANDSCAPE',
  'INTERIOR_DESIGN',
  'OTHER',
] as const;

export type DrawingDiscipline = (typeof DRAWING_DISCIPLINES)[number];

export type DrawingStatus =
  | 'DRAFT'
  | 'INTERNAL_CHECKING'
  | 'REVISION_REQUIRED'
  | 'APPROVED'
  | 'ISSUED'
  | 'SUPERSEDED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type DrawingIssuePurpose =
  | 'FOR_INFORMATION'
  | 'FOR_REVIEW'
  | 'FOR_APPROVAL'
  | 'FOR_TENDER'
  | 'GFC'
  | 'AS_BUILT';

export interface DrawingFileCapability {
  ext: string;
  previewMode: 'BROWSER_2D' | 'WEBGL_3D' | 'SOURCE_ONLY_REQUIRES_PREVIEW';
  nativeEditingSupported: false;
  label: string;
}

export const DRAWING_FILE_CAPABILITIES: Record<string, DrawingFileCapability> = {
  pdf: { ext: 'pdf', previewMode: 'BROWSER_2D', nativeEditingSupported: false, label: 'Browser 2D PDF Viewer' },
  png: { ext: 'png', previewMode: 'BROWSER_2D', nativeEditingSupported: false, label: 'Browser Image Viewer' },
  jpg: { ext: 'jpg', previewMode: 'BROWSER_2D', nativeEditingSupported: false, label: 'Browser Image Viewer' },
  dwg: { ext: 'dwg', previewMode: 'SOURCE_ONLY_REQUIRES_PREVIEW', nativeEditingSupported: false, label: 'Source CAD (Attach PDF/PNG for Preview)' },
  dxf: { ext: 'dxf', previewMode: 'SOURCE_ONLY_REQUIRES_PREVIEW', nativeEditingSupported: false, label: 'Source DXF (Attach PDF/PNG for Preview)' },
  rvt: { ext: 'rvt', previewMode: 'SOURCE_ONLY_REQUIRES_PREVIEW', nativeEditingSupported: false, label: 'Source Revit (Attach PDF/IFC for Preview)' },
  skp: { ext: 'skp', previewMode: 'SOURCE_ONLY_REQUIRES_PREVIEW', nativeEditingSupported: false, label: 'Source SketchUp (Attach PDF/GLB for Preview)' },
  ifc: { ext: 'ifc', previewMode: 'WEBGL_3D', nativeEditingSupported: false, label: 'WebGL IFC Inspection (Phase 05 BIM)' },
  obj: { ext: 'obj', previewMode: 'WEBGL_3D', nativeEditingSupported: false, label: 'WebGL 3D Mesh Preview' },
  stl: { ext: 'stl', previewMode: 'WEBGL_3D', nativeEditingSupported: false, label: 'WebGL 3D Mesh Preview' },
  glb: { ext: 'glb', previewMode: 'WEBGL_3D', nativeEditingSupported: false, label: 'WebGL glTF Binary Preview' },
  gltf: { ext: 'gltf', previewMode: 'WEBGL_3D', nativeEditingSupported: false, label: 'WebGL glTF Preview' },
};


export const FINANCE_PERMISSION_KEYS = {
  CASHIER_RECEIPT: 'finance:cashier:receipt',
  ACCOUNTANT_POST: 'finance:accountant:post',
  MANAGER_APPROVE: 'finance:manager:approve',
  REPORT_VIEW: 'finance:report:view',
} as const;


export const AI_SPECIALIZED_AGENTS = [
  { code: 'EXECUTIVE_AGENT', name: 'Executive AI Agent', domain: 'Portfolio, Margins & Approvals' },
  { code: 'CRM_AGENT', name: 'CRM AI Agent', domain: 'Leads, Follow-ups & Proposals' },
  { code: 'PM_AGENT', name: 'Project Manager AI Agent', domain: 'WBS, Delays & Schedule Risks' },
  { code: 'ARCHITECT_AGENT', name: 'Architect AI Agent', domain: 'Design Stages, RFIs & Drawings' },
  { code: 'ESTIMATION_AGENT', name: 'Estimation AI Agent', domain: 'BOQ Assistance & Rate Comparison' },
  { code: 'SITE_AGENT', name: 'Site Engineer AI Agent', domain: 'DPR Drafting & Site Summaries' },
  { code: 'PROCUREMENT_AGENT', name: 'Procurement AI Agent', domain: 'Vendor Quotes & Material Planning' },
  { code: 'FINANCE_AGENT', name: 'Finance AI Agent', domain: 'Invoices & Anomaly Detection' },
  { code: 'HR_AGENT', name: 'HR AI Agent', domain: 'Attendance & Policy Summaries' },
  { code: 'QUALITY_AGENT', name: 'Quality AI Agent', domain: 'ITP & NCR Summaries (No Cert)' },
  { code: 'SAFETY_DOC_AGENT', name: 'Safety Documentation AI Agent', domain: 'TBT & Hazard Logs (No Cert)' },
  { code: 'DOCUMENT_AGENT', name: 'Document AI Agent', domain: 'Classification & Metadata' },
  { code: 'BIM_AGENT', name: 'BIM AI Agent', domain: 'IFC Elements & Clash Summaries' },
] as const;

export const HIGH_RISK_AI_ACTIONS = [
  'PAYMENT',
  'PAYROLL_RELEASE',
  'CONTRACT_EXECUTION',
  'HIGH_VALUE_PURCHASE',
  'DESIGN_CERTIFICATION',
  'SAFETY_CERTIFICATION',
  'LEGAL_NOTICE',
  'STATUTORY_SUBMISSION',
  'CRITICAL_DELETION',
] as const;

export type HighRiskAiAction = (typeof HIGH_RISK_AI_ACTIONS)[number];


export const PROCUREMENT_PERMISSION_KEYS = {
  VENDOR_MANAGE: 'procurement:vendor:manage',
  REQUISITION_CREATE: 'procurement:requisition:create',
  REQUISITION_APPROVE: 'procurement:requisition:approve',
  RFQ_MANAGE: 'procurement:rfq:manage',
  PO_CREATE: 'procurement:po:create',
  PO_APPROVE: 'procurement:po:approve',
  GRN_RECEIVE: 'procurement:grn:receive',
  INSPECTION_APPROVE: 'procurement:inspection:approve',
  INVENTORY_MANAGE: 'inventory:stock:manage',
  STOCK_ADJUST: 'inventory:stock:adjust',
  INVOICE_VERIFY: 'procurement:invoice:verify',
  PAYMENT_AUTHORIZE: 'procurement:payment:authorize',
  REPORTS_VIEW: 'procurement:reports:view',
} as const;

export const PROCUREMENT_AI_AGENTS = [
  { code: 'PROCUREMENT_AI', name: 'Procurement AI Agent', capability: 'Purchase recommendations & emergency sourcing' },
  { code: 'VENDOR_INTEL_AI', name: 'Vendor Intelligence AI Agent', capability: 'Vendor performance, KYC & risk scoring' },
  { code: 'STOCK_FORECAST_AI', name: 'Stock Forecasting AI Agent', capability: 'Consumption velocity & stockout prediction' },
  { code: 'REORDER_REC_AI', name: 'Reorder Recommendation Agent', capability: 'Min/max reorder quantity suggestions' },
  { code: 'PRICE_COMPARE_AI', name: 'Price Comparison Agent', capability: 'Multi-vendor quote, GST & discount analysis' },
  { code: 'GRN_VERIFY_AI', name: 'GRN Document Verification Agent', capability: 'Delivery challan vs PO variance check' },
  { code: 'INVOICE_OCR_AI', name: 'Invoice OCR & Matching Agent', capability: 'Supplier invoice extraction & 3-way match' },
  { code: 'FRAUD_ANOMALY_AI', name: 'Fraud & Anomaly Detection Agent', capability: 'Duplicate invoice, rate spike & split-PO detection' },
] as const;


export const FINANCE_EXTENDED_PERMISSION_KEYS = {
  ...FINANCE_PERMISSION_KEYS,
  BUDGET_MANAGE: 'finance:budget:manage',
  ASSET_MANAGE: 'finance:asset:manage',
  PERIOD_LOCK: 'finance:period:lock',
} as const;

export const GST_PERMISSION_KEYS = {
  REG_MANAGE: 'gst:registration:manage',
  RETURN_PREPARE: 'gst:return:prepare',
  RETURN_APPROVE: 'gst:return:approve',
  RETURN_SUBMIT: 'gst:return:submit',
} as const;

export const HR_ATTENDANCE_PERMISSION_KEYS = {
  EMPLOYEE_MANAGE: 'hr:employee:manage',
  EMPLOYEE_VIEW: 'hr:employee:view',
  ATTENDANCE_MANAGE: 'hr:attendance:manage',
  FACE_REGISTER: 'hr:face:register',
  WORKPLACE_MANAGE: 'hr:workplace:manage',
  PAYROLL_PROCESS: 'hr:payroll:process',
  PAYROLL_APPROVE: 'hr:payroll:approve',
  SALARY_VIEW: 'hr:salary:view',
} as const;

export const HANDOVER_PERMISSION_KEYS = {
  CREATE: 'handover:record:create',
  DEFECT_MANAGE: 'handover:defect:manage',
  DEFECT_INSPECT: 'handover:defect:inspect',
  APPROVE: 'handover:record:approve',
  DLP_MANAGE: 'handover:dlp:manage',
  RETENTION_APPROVE: 'handover:retention:approve',
} as const;

export const ENTERPRISE_AI_AGENTS = [
  { code: 'FINANCE_EXPENSE_AI', domain: 'FINANCE', name: 'Expense & Anomaly AI', capability: 'Expense classification, cashflow forecast & budget variance' },
  { code: 'GST_COMPLIANCE_AI', domain: 'GST', name: 'GST & ITC Reconciliation AI', capability: 'Invoice OCR, HSN classification, ITC & GSTR mismatch detection' },
  { code: 'HR_WORKFORCE_AI', domain: 'HR', name: 'HR & Payroll Intelligence AI', capability: 'Onboarding, payroll anomaly & workforce analytics' },
  { code: 'ATTENDANCE_SECURITY_AI', domain: 'ATTENDANCE', name: 'Face & GPS Anti-Spoof AI', capability: 'Liveness risk, GPS anomaly & suspicious attempt detection' },
  { code: 'HANDOVER_DLP_AI', domain: 'HANDOVER', name: 'Handover & DLP Copilot AI', capability: 'Checklist verification, snag prioritization & DLP obligation monitoring' },
] as const;
