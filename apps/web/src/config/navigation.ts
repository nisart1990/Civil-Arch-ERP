import type { RoleCode } from '@erp/shared-types';

export interface NavItem {
  label: string;
  href: string;
  moduleKey: string;
  badge?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const SIDEBAR_NAV_GROUPS: NavGroup[] = [
  {
    title: 'Core Workspace',
    items: [
      { label: 'Role Dashboard', href: '/', moduleKey: 'dashboard' },
      { label: 'CRM & Lead Pipeline', href: '/crm', moduleKey: 'crm', badge: '6 Leads' },
      { label: 'Clients', href: '/clients', moduleKey: 'clients' },
      { label: 'Proposals', href: '/proposals', moduleKey: 'proposals' },
      { label: 'Project Workspace', href: '/projects', moduleKey: 'projects', badge: '6 Active' },
    ],
  },
  {
    title: 'Design & Engineering',
    items: [
      { label: 'Architecture & Eng', href: '/drawings', moduleKey: 'arch' },
      { label: 'CAD & Drawings', href: '/drawings', moduleKey: 'cad', badge: 'GFC' },
      { label: 'BIM 3D Management', href: '/bim', moduleKey: 'bim', badge: '3D/5D' },
      { label: 'Document Control (DMS)', href: '/?module=dms', moduleKey: 'dms' },
    ],
  },
  {
    title: 'Commercial & Contracts',
    items: [
      { label: 'BOQ & Estimation', href: '/boq', moduleKey: 'boq', badge: 'v2' },
      { label: 'Tenders & Contracts', href: '/boq?tab=tenders', moduleKey: 'tenders' },
    ],
  },
  {
    title: 'Site & Supply Chain',
    items: [
      { label: 'Site Operations (DPR)', href: '/site', moduleKey: 'site' },
      { label: 'Mobile Field (Offline)', href: '/field', moduleKey: 'field', badge: 'Sync' },
      { label: 'Labour & Attendance', href: '/site?tab=labour', moduleKey: 'labour' },
      { label: 'Procurement & Vendors', href: '/procurement', moduleKey: 'procurement' },
      { label: 'Inventory & Stores', href: '/procurement?tab=ledger', moduleKey: 'inventory' },
      { label: 'Quality (QA/QC)', href: '/qa-safety', moduleKey: 'qa' },
      { label: 'Safety (EHS)', href: '/qa-safety?tab=safety', moduleKey: 'safety' },
    ],
  },
  {
    title: 'Finance, HR & Handover',
    items: [
      { label: 'Finance & Accounting', href: '/finance', moduleKey: 'finance' },
      { label: 'GST & Taxation', href: '/finance?tab=gst', moduleKey: 'gst' },
      { label: 'HR & Payroll', href: '/hr', moduleKey: 'hr' },
      { label: 'Handover & DLP', href: '/portals?tab=handover', moduleKey: 'handover' },
    ],
  },
  {
    title: 'Intelligence & Admin',
    items: [
      { label: 'AI Command Centre', href: '/ai', moduleKey: 'ai', badge: '13 Agents' },
      { label: 'Client & Contractor Portals', href: '/portals', moduleKey: 'portals' },
    ],
  },
  {
    title: 'Administration & Security',
    items: [
      { label: 'Company Settings', href: '/settings', moduleKey: 'settings' },
      { label: 'Branch Management', href: '/admin/branches', moduleKey: 'branches' },
      { label: 'Departments & Teams', href: '/admin/departments', moduleKey: 'departments' },
      { label: 'User Management', href: '/admin/users', moduleKey: 'users' },
      { label: 'Roles & Permissions', href: '/admin/roles', moduleKey: 'roles', badge: '21 Roles' },
      { label: 'Audit Logs', href: '/admin/audit', moduleKey: 'audit' },
      { label: 'Notification Settings', href: '/admin/notifications', moduleKey: 'notif-settings' },
    ],
  },
];

export interface RoleMetric {
  label: string;
  value: string;
  delta: string;
  tone: 'positive' | 'warning' | 'neutral';
}

export const ROLE_DASHBOARD_DATA: Partial<Record<
  RoleCode,
  {
    headline: string;
    subtitle: string;
    metrics: RoleMetric[];
    approvals: { id: string; title: string; project: string; amountOrStage: string }[];
  }
>> = {
  MANAGING_DIRECTOR: {
    headline: 'Executive Portfolio Command',
    subtitle: 'Consolidated margin, cash flow, and high-value approval gates across all active sites.',
    metrics: [
      { label: 'Active Contract Value', value: '₹142.8 Cr', delta: '+12.4% YoY', tone: 'positive' },
      { label: 'Portfolio Gross Margin', value: '18.6%', delta: '+0.8% vs baseline', tone: 'positive' },
      { label: 'Pending High-Value Approvals', value: '7 Items', delta: '₹3.4 Cr total', tone: 'warning' },
      { label: 'Overdue RA Receivables', value: '₹4.15 Cr', delta: '3 clients > 30d', tone: 'warning' },
    ],
    approvals: [
      { id: 'PO-2026-084', title: 'TMT Steel 550D — 120 MT Bulk PO', project: 'Skyline Commercial Tower', amountOrStage: '₹78.4 Lakhs' },
      { id: 'BOQ-REV-04', title: 'BOQ Revision R4 (Facade & Glazing)', project: 'Nexus IT Park Phase II', amountOrStage: '+₹1.12 Cr Variance' },
    ],
  },
  PROJECT_MANAGER: {
    headline: 'Project Delivery & WBS Control',
    subtitle: 'Schedule adherence, critical path alerts, and subcontractor coordination.',
    metrics: [
      { label: 'Schedule Performance (SPI)', value: '0.96', delta: '2 milestones at risk', tone: 'warning' },
      { label: 'DPR Compliance Today', value: '5 / 6 Sites', delta: '83% submitted', tone: 'neutral' },
      { label: 'Open RFIs', value: '14', delta: '4 past 48h SLA', tone: 'warning' },
      { label: 'Certified RA Billing (MTD)', value: '₹6.20 Cr', delta: '94% of target', tone: 'positive' },
    ],
    approvals: [
      { id: 'IND-419', title: 'M40 Ready-Mix Concrete Indent (180 Cum)', project: 'Skyline Commercial Tower', amountOrStage: 'L1 Qty Check' },
      { id: 'RA-SUB-19', title: 'MEP Subcontractor RA Bill #07', project: 'Horizon Residences', amountOrStage: '₹24.6 Lakhs' },
    ],
  },
  ARCHITECT: {
    headline: 'Design Studio & BIM Coordination',
    subtitle: 'Drawing revision lifecycle, GFC releases, and clash resolution.',
    metrics: [
      { label: 'Drawings Pending GFC', value: '11 Sheets', delta: 'Structural + MEP', tone: 'warning' },
      { label: 'Open BIM Clashes', value: '9 Hard', delta: 'HVAC vs Beam Grid C', tone: 'warning' },
      { label: 'RFIs Resolved This Week', value: '18', delta: 'Avg 19h turnaround', tone: 'positive' },
      { label: 'Active Design Projects', value: '8', delta: '3 in DD, 5 in GFC', tone: 'neutral' },
    ],
    approvals: [
      { id: 'DWG-STR-204', title: 'Podium Slab Reinforcement — Rev R2 (GFC)', project: 'Skyline Commercial Tower', amountOrStage: 'GFC Sign-off' },
      { id: 'SUB-FAC-09', title: 'Unitized Curtain Wall Shop Drawing', project: 'Nexus IT Park Phase II', amountOrStage: 'Architect Review' },
    ],
  },
  QUANTITY_SURVEYOR: {
    headline: 'BOQ, Rate Analysis & Tendering',
    subtitle: 'Cost-to-complete tracking, SOR benchmarks, and variation order valuation.',
    metrics: [
      { label: 'BOQ Cost Variance', value: '+2.1%', delta: 'Steel rate escalation', tone: 'warning' },
      { label: 'Active Tenders Under Eval', value: '4', delta: '12 vendor bids', tone: 'neutral' },
      { label: 'Measured Qty Verified', value: '74.5%', delta: 'Synced with Site DPR', tone: 'positive' },
      { label: 'Variation Orders Pending', value: '₹1.85 Cr', delta: '5 items', tone: 'neutral' },
    ],
    approvals: [
      { id: 'VO-012', title: 'Additional Basement Dewatering & Shoring', project: 'Metro Civic Center', amountOrStage: '₹38.2 Lakhs' },
    ],
  },
  SITE_ENGINEER: {
    headline: 'Site Execution & Daily Progress',
    subtitle: 'Today’s muster roll, concrete pours, material indents, and safety permits.',
    metrics: [
      { label: 'Labour Strength Today', value: '248', delta: '182 skilled, 66 helper', tone: 'positive' },
      { label: 'Active Work Permits (PTW)', value: '6', delta: 'Height & Hot-Work', tone: 'neutral' },
      { label: 'Open QA Snags / NCRs', value: '3', delta: 'Block B Slab Pour', tone: 'warning' },
      { label: 'Cement Stock on Site', value: '1,420 Bags', delta: '6 days cover', tone: 'positive' },
    ],
    approvals: [
      { id: 'DPR-TODAY', title: 'Daily Progress Report — Tower A', project: 'Skyline Commercial Tower', amountOrStage: 'Ready to Submit' },
    ],
  },
  PROCUREMENT_MANAGER: {
    headline: 'Procurement & Multi-Site Stores',
    subtitle: 'Pending indents, vendor RFQs, GRN three-way matching, and min-stock alerts.',
    metrics: [
      { label: 'Open Material Indents', value: '16', delta: '5 urgent (<48h)', tone: 'warning' },
      { label: 'POs Awaiting Dispatch', value: '9', delta: '₹1.42 Cr value', tone: 'neutral' },
      { label: 'GRN Three-Way Mismatches', value: '2', delta: 'Qty/Rate hold', tone: 'warning' },
      { label: 'Inventory Valuation', value: '₹8.94 Cr', delta: 'Across 6 site stores', tone: 'positive' },
    ],
    approvals: [
      { id: 'GRN-774', title: 'Ultratech OPC 53 — 600 Bags Receipt', project: 'Horizon Residences', amountOrStage: 'Invoice Match' },
    ],
  },
  ACCOUNTANT: {
    headline: 'Finance, GST & Statutory Control',
    subtitle: 'Cash position, AP/AR aging, GST 2B reconciliation, and TDS compliance.',
    metrics: [
      { label: 'Net Cash & Bank Balance', value: '₹19.4 Cr', delta: '+₹2.1 Cr this week', tone: 'positive' },
      { label: 'Payables Due (7 Days)', value: '₹3.85 Cr', delta: '28 vendor invoices', tone: 'neutral' },
      { label: 'GST Input Credit (2B)', value: '97.4% Matched', delta: '₹4.2L mismatch', tone: 'warning' },
      { label: 'TDS Payable (Sec 194C/J)', value: '₹18.6 Lakhs', delta: 'Due 7th next month', tone: 'neutral' },
    ],
    approvals: [
      { id: 'PAY-902', title: 'Weekly Subcontractor & Vendor Payout Batch', project: 'All Projects', amountOrStage: '₹1.15 Cr' },
    ],
  },
  QUALITY_MANAGER: {
    headline: 'Quality Assurance & Site EHS',
    subtitle: 'ITP inspections, concrete cube test results, NCRs, and zero-incident tracking.',
    metrics: [
      { label: 'Safe Man-Hours (LTI Free)', value: '412,500', delta: '148 days incident-free', tone: 'positive' },
      { label: 'Open NCRs', value: '5', delta: '2 overdue CAPA', tone: 'warning' },
      { label: 'Cube Tests Passed (28d)', value: '98.7%', delta: '78 / 79 samples', tone: 'positive' },
      { label: 'Toolbox Talks Today', value: '6 / 6', delta: '100% coverage', tone: 'positive' },
    ],
    approvals: [
      { id: 'PTW-118', title: 'Tower Crane Erection & Load Test Permit', project: 'Skyline Commercial Tower', amountOrStage: 'Safety Sign-off' },
    ],
  },
  CLIENT: {
    headline: 'Client Project Portal',
    subtitle: 'Milestone progress, released drawings, and certified billing.',
    metrics: [
      { label: 'Overall Completion', value: '64.2%', delta: 'On schedule', tone: 'positive' },
      { label: 'Released GFC Drawings', value: '148', delta: '4 new this week', tone: 'neutral' },
      { label: 'Certified Invoices', value: '₹28.4 Cr', delta: 'Paid to date', tone: 'positive' },
      { label: 'Pending Client Sign-offs', value: '2', delta: 'Lobby finish sample', tone: 'warning' },
    ],
    approvals: [],
  },
  CONTRACTOR: {
    headline: 'Subcontractor Portal',
    subtitle: 'Work orders, RA bill submissions, and labour compliance.',
    metrics: [
      { label: 'Active Work Orders', value: '3', delta: '₹4.8 Cr total', tone: 'neutral' },
      { label: 'RA Bill Under Review', value: '₹24.6 Lakhs', delta: 'Stage: PM Review', tone: 'neutral' },
      { label: 'Retention Held', value: '₹18.2 Lakhs', delta: '5% per contract', tone: 'neutral' },
      { label: 'PF/ESIC Compliance', value: 'Valid', delta: 'Expires in 45 days', tone: 'positive' },
    ],
    approvals: [],
  },
};
