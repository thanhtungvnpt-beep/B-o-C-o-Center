import type {
  VaultReportType,
  VaultSubmission,
  VaultSubmissionVersion,
  VaultUserPermission,
  VaultVendor,
} from '../types/vault';

export const DEFAULT_VENDORS_SEED: Omit<
  VaultVendor,
  'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'
>[] = [
  { id: 'v_sev', code: 'SEV', name: 'SEV (Central)', badgeColor: '#1D70F5', isCentral: true, isActive: true, sortOrder: 1 },
  { id: 'v_khv', code: 'KHV', name: 'KHV', badgeColor: '#0EA5E9', isCentral: false, isActive: true, sortOrder: 2 },
  { id: 'v_daal', code: 'DAAL', name: 'DAAL', badgeColor: '#10B981', isCentral: false, isActive: true, sortOrder: 3 },
  { id: 'v_dreamtech', code: 'DREAM TECH', name: 'DREAM TECH', badgeColor: '#6366F1', isCentral: false, isActive: true, sortOrder: 4 },
  { id: 'v_ktech', code: 'KTECH', name: 'KTECH', badgeColor: '#F59E0B', isCentral: false, isActive: true, sortOrder: 5 },
  { id: 'v_hstec', code: 'HSTEC', name: 'HSTEC', badgeColor: '#16A34A', isCentral: false, isActive: true, sortOrder: 6 },
  { id: 'v_hojeongb', code: 'HOJEONGB', name: 'HOJEONGB', badgeColor: '#2563EB', isCentral: false, isActive: true, sortOrder: 7 },
  { id: 'v_hojeongvina', code: 'HOJEONG VINA', name: 'HOJEONG VINA', badgeColor: '#7C3AED', isCentral: false, isActive: true, sortOrder: 8 },
];

export const DEFAULT_REPORT_TYPES_SEED: Omit<
  VaultReportType,
  'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'
>[] = [
  // EQM - DAILY (Matches Reference Image)
  {
    id: 'rt_eqm_daily_machine',
    module: 'EQM',
    period: 'DAILY',
    name: 'Máy móc hoạt động',
    subLabel: 'Daily Machine Status',
    description: 'Kiểm tra tình trạng vận hành máy móc theo dây chuyền trong ngày.',
    iconKey: 'settings',
    deadlineTime: '10:30',
    windowStart: '07:30',
    windowEnd: '17:30',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_eqm_daily_incident',
    module: 'EQM',
    period: 'DAILY',
    name: 'Sự cố trong ngày',
    subLabel: 'Incident Report',
    description: 'Báo cáo sự cố dừng máy, lỗi cảm biến, thiết bị phát sinh.',
    iconKey: 'alert',
    deadlineTime: '17:00',
    windowStart: '07:30',
    windowEnd: '18:00',
    isHidden: false,
    sortOrder: 2,
  },
  {
    id: 'rt_eqm_daily_maintenance',
    module: 'EQM',
    period: 'DAILY',
    name: 'Bảo trì',
    subLabel: 'Maintenance Report',
    description: 'Nhật ký bảo trì định kỳ, thay thế linh kiện và hiệu chuẩn.',
    iconKey: 'wrench',
    deadlineTime: '16:30',
    windowStart: '07:30',
    windowEnd: '17:30',
    isHidden: false,
    sortOrder: 3,
  },
  {
    id: 'rt_eqm_daily_performance',
    module: 'EQM',
    period: 'DAILY',
    name: 'Hiệu suất thiết bị',
    subLabel: 'Equipment Performance',
    description: 'Tổng hợp OEE, thời gian chạy máy và hiệu suất sử dụng thiết bị.',
    iconKey: 'chart',
    deadlineTime: '17:30',
    windowStart: '08:00',
    windowEnd: '18:30',
    isHidden: false,
    sortOrder: 4,
  },
  // EQM - HOURLY
  {
    id: 'rt_eqm_hourly_temp',
    module: 'EQM',
    period: 'HOURLY',
    name: 'Thông số máy theo giờ',
    subLabel: 'Hourly Parameter Check',
    description: 'Ghi nhận nhiệt độ, áp suất, tốc độ trục chính theo khung giờ.',
    iconKey: 'clock',
    deadlineTime: '10:15',
    windowStart: '08:00',
    windowEnd: '22:00',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_eqm_hourly_downtime',
    module: 'EQM',
    period: 'HOURLY',
    name: 'Cảnh báo dừng máy',
    subLabel: 'Hourly Downtime Log',
    description: 'Ghi nhận nhanh thời gian dừng line theo từng ca giờ.',
    iconKey: 'alert',
    deadlineTime: '10:30',
    windowStart: '08:00',
    windowEnd: '22:00',
    isHidden: false,
    sortOrder: 2,
  },
  // EQM - WEEKLY
  {
    id: 'rt_eqm_weekly_pm',
    module: 'EQM',
    period: 'WEEKLY',
    name: 'Kế hoạch bảo trì tuần',
    subLabel: 'Weekly PM Schedule',
    description: 'Tổng kết công tác bảo trì phòng ngừa và vật tư tiêu hao tuần.',
    iconKey: 'wrench',
    deadlineTime: '17:00',
    windowStart: '08:00',
    windowEnd: '18:00',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_eqm_weekly_oee',
    module: 'EQM',
    period: 'WEEKLY',
    name: 'Tổng hợp OEE tuần',
    subLabel: 'Weekly OEE Summary',
    description: 'Phân tích hiệu suất thiết bị toàn nhà máy theo tuần.',
    iconKey: 'chart',
    deadlineTime: '17:30',
    windowStart: '08:00',
    windowEnd: '18:00',
    isHidden: false,
    sortOrder: 2,
  },
  // EQM - MONTHLY
  {
    id: 'rt_eqm_monthly_audit',
    module: 'EQM',
    period: 'MONTHLY',
    name: 'Kiểm định an toàn thiết bị',
    subLabel: 'Monthly Safety Audit',
    description: 'Báo cáo kiểm tra định kỳ an toàn máy móc và thiết bị nâng.',
    iconKey: 'shield',
    deadlineTime: '17:00',
    windowStart: '08:00',
    windowEnd: '18:00',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_eqm_monthly_spare',
    module: 'EQM',
    period: 'MONTHLY',
    name: 'Báo cáo phụ tùng thay thế',
    subLabel: 'Monthly Spare Parts',
    description: 'Thống kê tồn kho và chi phí linh kiện thay thế tháng.',
    iconKey: 'clipboard',
    deadlineTime: '17:30',
    windowStart: '08:00',
    windowEnd: '18:00',
    isHidden: false,
    sortOrder: 2,
  },
  // PRODUCTION - DAILY (Ready for expansion)
  {
    id: 'rt_prod_daily_output',
    module: 'PRODUCTION',
    period: 'DAILY',
    name: 'Sản lượng sản xuất ngày',
    subLabel: 'Daily Output Plan vs Actual',
    description: 'So sánh sản lượng kế hoạch và thực tế theo từng line.',
    iconKey: 'factory',
    deadlineTime: '17:30',
    windowStart: '08:00',
    windowEnd: '18:30',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_prod_daily_wip',
    module: 'PRODUCTION',
    period: 'DAILY',
    name: 'Báo cáo tồn bán thành phẩm',
    subLabel: 'Daily WIP Inventory',
    description: 'Theo dõi lượng WIP chuyển ca giữa các công đoạn.',
    iconKey: 'clipboard',
    deadlineTime: '18:00',
    windowStart: '08:00',
    windowEnd: '19:00',
    isHidden: false,
    sortOrder: 2,
  },
  // QUALITY - DAILY (Ready for expansion)
  {
    id: 'rt_qual_daily_iqc',
    module: 'QUALITY',
    period: 'DAILY',
    name: 'Kiểm tra chất lượng đầu vào',
    subLabel: 'Daily IQC Inspection',
    description: 'Tỷ lệ NG và kết quả kiểm tra lô nguyên vật liệu trong ngày.',
    iconKey: 'shield',
    deadlineTime: '16:30',
    windowStart: '08:00',
    windowEnd: '17:30',
    isHidden: false,
    sortOrder: 1,
  },
  {
    id: 'rt_qual_daily_oqc',
    module: 'QUALITY',
    period: 'DAILY',
    name: 'Báo cáo lỗi thành phẩm',
    subLabel: 'Daily OQC Defect Log',
    description: 'Thống kê lỗi ngoại quan, kích thước và tỷ lệ PPM theo ca.',
    iconKey: 'alert',
    deadlineTime: '17:30',
    windowStart: '08:00',
    windowEnd: '18:30',
    isHidden: false,
    sortOrder: 2,
  },
];

export function buildDemoSubmissions(reportDate = '2026-12-18'): {
  submissions: VaultSubmission[];
  versions: Record<string, VaultSubmissionVersion[]>;
} {
  const specs: {
    rtId: string;
    vendorId: string;
    time: string;
    fileName: string;
    uploader: string;
    status?: 'submitted' | 'late';
    module?: 'EQM' | 'PRODUCTION' | 'QUALITY';
    period?: 'DAILY' | 'HOURLY' | 'WEEKLY' | 'MONTHLY';
    periodKey?: string;
  }[] = [
    // Row 1: Daily Machine Status
    { rtId: 'rt_eqm_daily_machine', vendorId: 'v_sev', time: '08:30', fileName: 'SEV_Machine_Status_1812.xlsx', uploader: 'Nguyễn Minh Tuấn' },
    { rtId: 'rt_eqm_daily_machine', vendorId: 'v_khv', time: '09:10', fileName: 'KHV_Daily_Machine_1812.xlsx', uploader: 'Trần Văn Hùng' },
    { rtId: 'rt_eqm_daily_machine', vendorId: 'v_dreamtech', time: '09:20', fileName: 'DREAMTECH_EQM_1812.xlsx', uploader: 'Lê Thị Lan' },
    { rtId: 'rt_eqm_daily_machine', vendorId: 'v_hstec', time: '09:40', fileName: 'HSTEC_MachineCheck_1812.xlsx', uploader: 'Phạm Đức Anh' },
    { rtId: 'rt_eqm_daily_machine', vendorId: 'v_hojeongvina', time: '10:00', fileName: 'HJV_Machine_Status_1812.xlsx', uploader: 'Kim Min-su' },

    // Row 2: Incident Report
    { rtId: 'rt_eqm_daily_incident', vendorId: 'v_khv', time: '09:15', fileName: 'KHV_Incident_Log_1812.xlsx', uploader: 'Trần Văn Hùng' },
    { rtId: 'rt_eqm_daily_incident', vendorId: 'v_ktech', time: '09:25', fileName: 'KTECH_LineStop_1812.xlsx', uploader: 'Vũ Hoàng Nam' },
    { rtId: 'rt_eqm_daily_incident', vendorId: 'v_hojeongb', time: '09:50', fileName: 'HJB_Incident_1812.xlsx', uploader: 'Đỗ Quang Huy' },

    // Row 3: Maintenance Report
    { rtId: 'rt_eqm_daily_maintenance', vendorId: 'v_sev', time: '08:45', fileName: 'SEV_PM_Report_1812.xlsx', uploader: 'Nguyễn Minh Tuấn' },
    { rtId: 'rt_eqm_daily_maintenance', vendorId: 'v_daal', time: '09:30', fileName: 'DAAL_Maintenance_1812.xlsx', uploader: 'Bùi Thanh Hà' },
    { rtId: 'rt_eqm_daily_maintenance', vendorId: 'v_hstec', time: '09:55', fileName: 'HSTEC_PM_1812.xlsx', uploader: 'Phạm Đức Anh' },
    { rtId: 'rt_eqm_daily_maintenance', vendorId: 'v_hojeongvina', time: '10:15', fileName: 'HJV_Maintenance_1812.xlsx', uploader: 'Kim Min-su' },

    // Row 4: Equipment Performance
    { rtId: 'rt_eqm_daily_performance', vendorId: 'v_khv', time: '09:20', fileName: 'KHV_OEE_Daily_1812.xlsx', uploader: 'Trần Văn Hùng' },
    { rtId: 'rt_eqm_daily_performance', vendorId: 'v_dreamtech', time: '09:35', fileName: 'DREAMTECH_OEE_1812.xlsx', uploader: 'Lê Thị Lan' },
    { rtId: 'rt_eqm_daily_performance', vendorId: 'v_hojeongb', time: '09:55', fileName: 'HJB_Performance_1812.xlsx', uploader: 'Đỗ Quang Huy' },

    // Sample Production & Quality & Hourly so switching tabs feels alive
    { rtId: 'rt_eqm_hourly_temp', vendorId: 'v_sev', time: '09:55', fileName: 'SEV_Hourly_10h_1812.xlsx', uploader: 'Nguyễn Minh Tuấn', period: 'HOURLY', periodKey: `${reportDate}T10` },
    { rtId: 'rt_eqm_hourly_temp', vendorId: 'v_khv', time: '10:05', fileName: 'KHV_Hourly_10h_1812.xlsx', uploader: 'Trần Văn Hùng', period: 'HOURLY', periodKey: `${reportDate}T10` },
    { rtId: 'rt_prod_daily_output', vendorId: 'v_sev', time: '09:10', fileName: 'SEV_Production_1812.xlsx', uploader: 'Nguyễn Minh Tuấn', module: 'PRODUCTION' },
    { rtId: 'rt_prod_daily_output', vendorId: 'v_daal', time: '10:15', fileName: 'DAAL_Output_1812.xlsx', uploader: 'Bùi Thanh Hà', module: 'PRODUCTION' },
    { rtId: 'rt_qual_daily_iqc', vendorId: 'v_sev', time: '08:50', fileName: 'SEV_IQC_1812.xlsx', uploader: 'Phạm Thu Trang', module: 'QUALITY' },
  ];

  const submissions: VaultSubmission[] = [];
  const versions: Record<string, VaultSubmissionVersion[]> = {};

  specs.forEach((s, idx) => {
    const id = `demo_sub_${idx + 1}`;
    const uploadedAt = `${reportDate}T${s.time}:00+07:00`;
    const module = s.module ?? 'EQM';
    const period = s.period ?? 'DAILY';
    const periodKey = s.periodKey ?? reportDate;

    submissions.push({
      id,
      ownerId: 'demo',
      module,
      period,
      periodKey,
      reportDate,
      reportTypeId: s.rtId,
      vendorId: s.vendorId,
      status: s.status ?? 'submitted',
      isDuplicate: false,
      fileName: s.fileName,
      fileSize: 28400 + idx * 1240,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileUrl: `demo://${s.fileName}`,
      uploadedBy: s.uploader,
      uploadedAt,
      versionCount: 1,
      createdAt: uploadedAt,
      updatedAt: uploadedAt,
      isCloudSynced: false,
      isDemoData: true,
    });

    versions[id] = [
      {
        id: `${id}_v1`,
        ownerId: 'demo',
        submissionId: id,
        versionNumber: 1,
        fileName: s.fileName,
        fileSize: 28400 + idx * 1240,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileUrl: `demo://${s.fileName}`,
        uploadedBy: s.uploader,
        status: s.status ?? 'submitted',
        createdAt: uploadedAt,
      },
    ];
  });

  return { submissions, versions };
}

export const DEFAULT_USER_PERMISSIONS_SEED: Omit<
  VaultUserPermission,
  'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'
>[] = [
  {
    id: 'perm_admin_1',
    displayName: 'Tùn Ngo (Admin)',
    email: 'Ngotungvnpt@gmail.com',
    role: 'ADMIN',
    assignedVendorId: '',
    allowedModules: ['PRODUCTION', 'EQM', 'QUALITY'],
    isActive: true,
  },
  {
    id: 'perm_sev_1',
    displayName: 'Nguyễn Minh Tuấn',
    email: 'tuan.sev@factory.local',
    role: 'VENDOR_UPLOADER',
    assignedVendorId: 'v_sev',
    allowedModules: ['EQM', 'PRODUCTION'],
    isActive: true,
  },
  {
    id: 'perm_khv_1',
    displayName: 'Trần Văn Hùng',
    email: 'hung.khv@vendor.local',
    role: 'VENDOR_UPLOADER',
    assignedVendorId: 'v_khv',
    allowedModules: ['EQM'],
    isActive: true,
  },
];
