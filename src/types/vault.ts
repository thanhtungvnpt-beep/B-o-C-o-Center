export type VaultModule = 'PRODUCTION' | 'EQM' | 'QUALITY';
export type ReportPeriod = 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type VdrNavTab =
  | 'HOME'
  | 'VENDOR_DAILY'
  | 'CONTROL_TOWER'
  | 'PRODUCTION'
  | 'EQM'
  | 'QUALITY'
  | 'MANPOWER'
  | 'MATERIAL'
  | 'NEW_MODEL'
  | 'REPORTS'
  | 'AI_ADVISOR';
export type SidebarView = VdrNavTab;

export type SubmissionStatus = 'submitted' | 'late';
export type UserRole = 'ADMIN' | 'MANAGER' | 'VENDOR_UPLOADER';

export type ReportIconKey =
  | 'settings'
  | 'alert'
  | 'wrench'
  | 'chart'
  | 'clock'
  | 'shield'
  | 'factory'
  | 'clipboard';

export interface VaultVendor {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  badgeColor: string;
  isCentral: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
}

export interface VaultReportType {
  id: string;
  ownerId: string;
  module: VaultModule;
  period: ReportPeriod;
  name: string;
  subLabel: string;
  description: string;
  iconKey: ReportIconKey;
  deadlineTime: string; // HH:mm
  windowStart: string;  // HH:mm
  windowEnd: string;    // HH:mm
  isHidden: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
}

export interface VaultSubmissionVersion {
  id: string;
  ownerId: string;
  submissionId: string;
  versionNumber: number;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileUrl: string;
  uploadedBy: string;
  status: SubmissionStatus;
  note?: string;
  createdAt: string;
}

export interface VaultSubmission {
  id: string;
  ownerId: string;
  module: VaultModule;
  period: ReportPeriod;
  periodKey: string;   // e.g. '2026-12-18', '2026-12-18T10', '2026-W51', '2026-12'
  reportDate: string;  // YYYY-MM-DD
  reportTypeId: string;
  vendorId: string;
  status: SubmissionStatus;
  isDuplicate: boolean;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  versionCount: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
  isDemoData?: boolean;
}

export interface VaultUserPermission {
  id: string;
  ownerId: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedVendorId: string; // '' means all vendors
  allowedModules: VaultModule[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
}
