import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  ReportIconKey,
  ReportPeriod,
  UserRole,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultUserPermission,
  VaultVendor,
} from '../types/vault';

interface AdminSettingsViewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  permissions: VaultUserPermission[];
  selectedDate: string;
  activePeriodKey: string;
  currentRole: UserRole;
  currentAssignedVendorId: string;
  onChangePreviewRole: (role: UserRole, vendorId: string) => void;
  onSaveReportType: (
    editingId: string | null,
    input: Omit<VaultReportType, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
  ) => Promise<void>;
  onToggleHideReportType: (rt: VaultReportType) => Promise<void>;
  onReorderReportType: (rt: VaultReportType, direction: 'up' | 'down') => Promise<void>;
  onDeleteReportType: (rt: VaultReportType) => Promise<void>;
  onSaveVendor: (
    editing: VaultVendor | null,
    input: { code: string; name: string; badgeColor: string; isCentral: boolean; isActive: boolean; sortOrder: number }
  ) => Promise<void>;
  onSavePermission: (
    input: Omit<VaultUserPermission, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
  ) => Promise<void>;
  onDeletePermission: (perm: VaultUserPermission) => Promise<void>;
  onOpenSubmission: (sub: VaultSubmission) => void;
}

type AdminTab = 'report-types' | 'vendors' | 'permissions' | 'audit';

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  vendors,
  reportTypes,
  submissions,
  permissions,
  selectedDate,
  activePeriodKey,
  currentRole,
  currentAssignedVendorId,
  onChangePreviewRole,
  onSaveReportType,
  onToggleHideReportType,
  onReorderReportType,
  onDeleteReportType,
  onSaveVendor,
  onSavePermission,
  onDeletePermission,
  onOpenSubmission,
}) => {
  const [tab, setTab] = useState<AdminTab>('report-types');

  // Report Types Form state
  const [filterModule, setFilterModule] = useState<VaultModule>('EQM');
  const [filterPeriod, setFilterPeriod] = useState<ReportPeriod>('DAILY');
  const [editingRtId, setEditingRtId] = useState<string | null>(null);
  const [rtName, setRtName] = useState('');
  const [rtSubLabel, setRtSubLabel] = useState('');
  const [rtDesc, setRtDesc] = useState('');
  const [rtIcon, setRtIcon] = useState<ReportIconKey>('settings');
  const [rtDeadline, setRtDeadline] = useState('17:00');
  const [rtStart, setRtStart] = useState('08:00');
  const [rtEnd, setRtEnd] = useState('18:00');
  const [isSavingRt, setIsSavingRt] = useState(false);

  // Vendor Form state
  const [editingVendor, setEditingVendor] = useState<VaultVendor | null>(null);
  const [vCode, setVCode] = useState('');
  const [vName, setVName] = useState('');
  const [vColor, setVColor] = useState('#2563EB');

  // Permission Form state
  const [pName, setPName] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pRole, setPRole] = useState<UserRole>('VENDOR_UPLOADER');
  const [pVendorId, setPVendorId] = useState(vendors[0]?.id ?? '');

  // Audit filter
  const [auditVendorFilter, setAuditVendorFilter] = useState('');

  const filteredReportTypes = useMemo(() => {
    return reportTypes
      .filter((rt) => rt.module === filterModule && rt.period === filterPeriod)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [reportTypes, filterModule, filterPeriod]);

  const missingTracker = useMemo(() => {
    const activeVendors = vendors.filter((v) => v.isActive);
    const activeTypes = reportTypes.filter(
      (rt) => rt.module === filterModule && rt.period === filterPeriod && !rt.isHidden
    );
    const submittedKeys = new Set(
      submissions
        .filter((s) => s.module === filterModule && s.period === filterPeriod && s.periodKey === activePeriodKey)
        .map((s) => `${s.reportTypeId}__${s.vendorId}`)
    );

    const missing: { vendor: VaultVendor; reportType: VaultReportType }[] = [];
    for (const v of activeVendors) {
      for (const rt of activeTypes) {
        if (!submittedKeys.has(`${rt.id}__${v.id}`)) {
          missing.push({ vendor: v, reportType: rt });
        }
      }
    }
    return missing;
  }, [vendors, reportTypes, submissions, filterModule, filterPeriod, activePeriodKey]);

  const startEditRt = (rt: VaultReportType) => {
    setEditingRtId(rt.id);
    setRtName(rt.name);
    setRtSubLabel(rt.subLabel);
    setRtDesc(rt.description);
    setRtIcon(rt.iconKey);
    setRtDeadline(rt.deadlineTime);
    setRtStart(rt.windowStart);
    setRtEnd(rt.windowEnd);
  };

  const resetRtForm = () => {
    setEditingRtId(null);
    setRtName('');
    setRtSubLabel('');
    setRtDesc('');
    setRtIcon('settings');
    setRtDeadline('17:00');
    setRtStart('08:00');
    setRtEnd('18:00');
  };

  const handleRtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rtName.trim()) return;
    setIsSavingRt(true);
    try {
      const existingRt = editingRtId ? reportTypes.find((r) => r.id === editingRtId) : null;
      await onSaveReportType(editingRtId, {
        module: filterModule,
        period: filterPeriod,
        name: rtName.trim(),
        subLabel: rtSubLabel.trim(),
        description: rtDesc.trim(),
        iconKey: rtIcon,
        deadlineTime: rtDeadline,
        windowStart: rtStart,
        windowEnd: rtEnd,
        isHidden: existingRt ? existingRt.isHidden : false,
        sortOrder: existingRt ? existingRt.sortOrder : filteredReportTypes.length + 1,
      });
      resetRtForm();
    } finally {
      setIsSavingRt(false);
    }
  };

  const handleVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vCode.trim() || !vName.trim()) return;
    await onSaveVendor(editingVendor, {
      code: vCode.trim().toUpperCase(),
      name: vName.trim(),
      badgeColor: vColor,
      isCentral: editingVendor ? editingVendor.isCentral : false,
      isActive: editingVendor ? editingVendor.isActive : true,
      sortOrder: editingVendor ? editingVendor.sortOrder : vendors.length + 1,
    });
    setEditingVendor(null);
    setVCode('');
    setVName('');
  };

  const handlePermSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !pEmail.trim()) return;
    await onSavePermission({
      displayName: pName.trim(),
      email: pEmail.trim(),
      role: pRole,
      assignedVendorId: pRole === 'VENDOR_UPLOADER' ? pVendorId : '',
      allowedModules: ['PRODUCTION', 'EQM', 'QUALITY'],
      isActive: true,
    });
    setPName('');
    setPEmail('');
  };

  const vendorMap = new Map(vendors.map((v) => [v.id, v]));
  const rtMap = new Map(reportTypes.map((r) => [r.id, r]));

  return (
    <div className="space-y-4">
      {/* Header & Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-b border-[#1A1A1A] bg-[#FCF9F2] p-5">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#524D44] uppercase">
            VDR 360° ADMINISTRATION & REPORT ARCHIVE
          </p>
          <h1 className="font-editorial text-2xl font-bold text-[#0B1D39]">
            Cấu hình danh mục báo cáo & Kiểm soát nộp (Admin)
          </h1>
          <p className="mt-0.5 text-xs text-[#423E37]">
            Thêm/sửa danh mục báo cáo theo chu kỳ, cấu hình hạn nộp, quản lý 8 đơn vị, phân quyền và theo dõi báo cáo thiếu.
          </p>
        </div>

        <div className="flex flex-wrap items-center border border-[#C9C1B0] bg-[#EFE9DC] p-1">
          {[
            { id: 'report-types', label: 'Danh mục báo cáo', icon: Plus },
            { id: 'vendors', label: 'Đơn vị / Vendor', icon: Users },
            { id: 'permissions', label: 'Phân quyền', icon: Shield },
            { id: 'audit', label: 'Lịch sử & Thiếu báo cáo', icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#0B1D39] text-[#FCF9F2]' : 'text-[#2E2A24] hover:bg-[#E4DEC9]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Report Types Config */}
      {tab === 'report-types' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-xl border border-[#D4E2F4] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div className="flex items-center gap-2">
                <select
                  value={filterModule}
                  onChange={(e) => setFilterModule(e.target.value as VaultModule)}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
                >
                  <option value="EQM">EQM (Thiết bị)</option>
                  <option value="PRODUCTION">PRODUCTION (Sản xuất)</option>
                  <option value="QUALITY">QUALITY (Chất lượng)</option>
                </select>
                <select
                  value={filterPeriod}
                  onChange={(e) => setFilterPeriod(e.target.value as ReportPeriod)}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
                >
                  <option value="HOURLY">Hourly (Theo giờ)</option>
                  <option value="DAILY">Daily (Theo ngày)</option>
                  <option value="WEEKLY">Weekly (Theo tuần)</option>
                  <option value="MONTHLY">Monthly (Theo tháng)</option>
                </select>
              </div>
              <span className="font-mono text-xs text-slate-500">
                {filteredReportTypes.length} loại báo cáo
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredReportTypes.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Chưa có loại báo cáo nào cho nhóm này. Hãy thêm mới ở khung bên phải.
                </div>
              ) : (
                filteredReportTypes.map((rt, idx) => (
                  <div
                    key={rt.id}
                    className={`flex items-center justify-between gap-3 px-5 py-3.5 ${
                      rt.isHidden ? 'bg-slate-50 opacity-65' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                        <span className="font-display text-sm font-semibold text-slate-900 truncate">
                          {rt.name}
                        </span>
                        {rt.subLabel && (
                          <span className="text-xs text-slate-500">({rt.subLabel})</span>
                        )}
                        {rt.isHidden && (
                          <span className="text-xs font-medium text-amber-700">· Đang ẩn</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                        Khung giờ: {rt.windowStart}–{rt.windowEnd} · Hạn nộp: {rt.deadlineTime}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onReorderReportType(rt, 'up')}
                        disabled={idx === 0}
                        title="Đưa lên"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onReorderReportType(rt, 'down')}
                        disabled={idx === filteredReportTypes.length - 1}
                        title="Đưa xuống"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleHideReportType(rt)}
                        title={rt.isHidden ? 'Hiện lại trên bảng' : 'Ẩn khỏi bảng (giữ lịch sử)'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        {rt.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditRt(rt)}
                        title="Sửa"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteReportType(rt)}
                        title="Xóa"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Add/Edit Report Type Form */}
          <form
            onSubmit={(e) => void handleRtSubmit(e)}
            className="rounded-xl border border-[#D4E2F4] bg-white p-5 space-y-3.5 h-fit"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {editingRtId ? 'Chỉnh sửa loại báo cáo' : `Thêm loại báo cáo (${filterModule} · ${filterPeriod})`}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tên hiển thị</label>
              <input
                type="text"
                required
                value={rtName}
                onChange={(e) => setRtName(e.target.value)}
                placeholder="VD: Kiểm tra nhiệt độ lò"
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tên tiếng Anh / phụ</label>
              <input
                type="text"
                value={rtSubLabel}
                onChange={(e) => setRtSubLabel(e.target.value)}
                placeholder="VD: Oven Temperature Check"
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700">Bắt đầu</label>
                <input
                  type="time"
                  value={rtStart}
                  onChange={(e) => setRtStart(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">Hạn nộp</label>
                <input
                  type="time"
                  value={rtDeadline}
                  onChange={(e) => setRtDeadline(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">Kết thúc</label>
                <input
                  type="time"
                  value={rtEnd}
                  onChange={(e) => setRtEnd(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Biểu tượng</label>
              <select
                value={rtIcon}
                onChange={(e) => setRtIcon(e.target.value as ReportIconKey)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
              >
                <option value="settings">Máy móc / Thiết bị</option>
                <option value="alert">Sự cố / Cảnh báo</option>
                <option value="wrench">Bảo trì / Sửa chữa</option>
                <option value="chart">Hiệu suất / OEE</option>
                <option value="clock">Theo giờ</option>
                <option value="shield">Chất lượng / An toàn</option>
                <option value="factory">Sản xuất</option>
                <option value="clipboard">Tổng hợp</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Mô tả</label>
              <textarea
                rows={2}
                value={rtDesc}
                onChange={(e) => setRtDesc(e.target.value)}
                placeholder="Ghi chú nội dung báo cáo..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={isSavingRt}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isSavingRt ? 'Đang lưu...' : editingRtId ? 'Cập nhật hàng' : 'Thêm hàng vào bảng'}
              </button>
              {editingRtId && (
                <button
                  type="button"
                  onClick={resetRtForm}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: Vendors */}
      {tab === 'vendors' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="overflow-x-auto rounded-xl border border-[#D4E2F4] bg-white">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                  <th className="px-4 py-3">Thứ tự</th>
                  <th className="px-4 py-3">Mã cột</th>
                  <th className="px-4 py-3">Tên đơn vị</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                      #{v.sortOrder}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        style={{ backgroundColor: v.badgeColor }}
                        className="inline-block rounded px-2 py-0.5 text-[11px] font-bold text-white"
                      >
                        {v.code}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{v.name}</td>
                    <td className="px-4 py-2.5">
                      {v.isActive ? (
                        <span className="text-emerald-700 font-medium">Đang hoạt động</span>
                      ) : (
                        <span className="text-slate-400">Tạm ẩn</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVendor(v);
                          setVCode(v.code);
                          setVName(v.name);
                          setVColor(v.badgeColor);
                        }}
                        className="font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveVendor(v, {
                            code: v.code,
                            name: v.name,
                            badgeColor: v.badgeColor,
                            isCentral: v.isCentral,
                            isActive: !v.isActive,
                            sortOrder: v.sortOrder,
                          })
                        }
                        className="font-medium text-slate-600 hover:underline cursor-pointer"
                      >
                        {v.isActive ? 'Tạm ẩn' : 'Kích hoạt'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={(e) => void handleVendorSubmit(e)}
            className="rounded-xl border border-[#D4E2F4] bg-white p-5 space-y-3.5 h-fit"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {editingVendor ? `Sửa đơn vị ${editingVendor.code}` : 'Thêm Vendor mới'}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700">Mã cột Vendor</label>
              <input
                type="text"
                required
                value={vCode}
                onChange={(e) => setVCode(e.target.value)}
                placeholder="VD: VENDOR_9"
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tên đầy đủ</label>
              <input
                type="text"
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="VD: Công ty TNHH..."
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Màu nhận diện</label>
              <input
                type="color"
                value={vColor}
                onChange={(e) => setVColor(e.target.value)}
                className="mt-1 h-9 w-20 cursor-pointer rounded border border-slate-200"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                {editingVendor ? 'Lưu đơn vị' : 'Thêm Vendor'}
              </button>
              {editingVendor && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingVendor(null);
                    setVCode('');
                    setVName('');
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: Role & Upload Permissions */}
      {tab === 'permissions' && (
        <div className="space-y-5">
          {/* Active Role Preview Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div>
              <p className="text-xs font-semibold text-blue-950">
                Chế độ kiểm thử phân quyền hiện tại
              </p>
              <p className="text-xs text-blue-800">
                Thử chuyển sang vai trò nhân viên của 1 Vendor để xem hệ thống khóa các cột của Vendor khác.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={currentRole}
                onChange={(e) => {
                  const role = e.target.value as UserRole;
                  onChangePreviewRole(
                    role,
                    role === 'VENDOR_UPLOADER' ? currentAssignedVendorId || vendors[0]?.id || '' : ''
                  );
                }}
                className="h-9 rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-slate-900"
              >
                <option value="ADMIN">ADMIN (Toàn quyền)</option>
                <option value="MANAGER">MANAGER (Xem & Quản lý)</option>
                <option value="VENDOR_UPLOADER">VENDOR UPLOADER (Chỉ nộp đúng Vendor)</option>
              </select>
              {currentRole === 'VENDOR_UPLOADER' && (
                <select
                  value={currentAssignedVendorId}
                  onChange={(e) => onChangePreviewRole('VENDOR_UPLOADER', e.target.value)}
                  className="h-9 rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-800"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      Đơn vị: {v.code}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="overflow-x-auto rounded-xl border border-[#D4E2F4] bg-white">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                    <th className="px-4 py-3">Nhân sự</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Vendor phụ trách</th>
                    <th className="px-4 py-3 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {permissions.map((perm) => {
                    const v = perm.assignedVendorId ? vendorMap.get(perm.assignedVendorId) : null;
                    return (
                      <tr key={perm.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">{perm.displayName}</td>
                        <td className="px-4 py-2.5 text-slate-600">{perm.email}</td>
                        <td className="px-4 py-2.5 font-mono text-blue-700">{perm.role}</td>
                        <td className="px-4 py-2.5">
                          {v ? v.code : <span className="text-slate-500">Tất cả 8 đơn vị</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void onDeletePermission(perm)}
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            Xóa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={(e) => void handlePermSubmit(e)}
              className="rounded-xl border border-[#D4E2F4] bg-white p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Cấp quyền người upload
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-700">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="VD: Nguyễn Văn A"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={pEmail}
                  onChange={(e) => setPEmail(e.target.value)}
                  placeholder="nhanvien@vendor.com"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Vai trò</label>
                <select
                  value={pRole}
                  onChange={(e) => setPRole(e.target.value as UserRole)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
                >
                  <option value="VENDOR_UPLOADER">Vendor Uploader</option>
                  <option value="MANAGER">Manager</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              {pRole === 'VENDOR_UPLOADER' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Đơn vị được phép nộp
                  </label>
                  <select
                    value={pVendorId}
                    onChange={(e) => setPVendorId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Thêm phân quyền
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: Missing Tracker & Upload History */}
      {tab === 'audit' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Missing Reports Tracker */}
          <div className="rounded-xl border border-[#D4E2F4] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Vendor còn thiếu báo cáo ({filterModule} · {filterPeriod})
                </h2>
                <p className="text-[11px] text-slate-500">Ngày: {selectedDate}</p>
              </div>
              <span className="font-mono text-xs font-semibold text-amber-700">
                Còn thiếu: {missingTracker.length}
              </span>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
              {missingTracker.length === 0 ? (
                <div className="flex items-center justify-center gap-2 p-8 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Tất cả đơn vị đã nộp đủ báo cáo!</span>
                </div>
              ) : (
                missingTracker.map(({ vendor, reportType }, i) => (
                  <div
                    key={`${vendor.id}-${reportType.id}-${i}`}
                    className="flex items-center justify-between px-5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        style={{ backgroundColor: vendor.badgeColor }}
                        className="rounded px-2 py-0.5 text-[10px] font-bold text-white shrink-0"
                      >
                        {vendor.code}
                      </span>
                      <span className="truncate font-medium text-slate-900">{reportType.name}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-amber-700 font-mono text-[11px] shrink-0">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Hạn {reportType.deadlineTime}</span>
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Upload History Log */}
          <div className="rounded-xl border border-[#D4E2F4] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Lịch sử upload gần đây
              </h2>
              <select
                value={auditVendorFilter}
                onChange={(e) => setAuditVendorFilter(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
              >
                <option value="">Tất cả Vendor</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
              {submissions
                .filter((s) => !auditVendorFilter || s.vendorId === auditVendorFilter)
                .map((sub) => {
                  const v = vendorMap.get(sub.vendorId);
                  const rt = rtMap.get(sub.reportTypeId);
                  return (
                    <div
                      key={sub.id}
                      onClick={() => onOpenSubmission(sub)}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-blue-50/40 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{v?.code || sub.vendorId}</span>
                          <span className="text-slate-400">·</span>
                          <span className="truncate text-slate-700">{rt?.name || sub.reportTypeId}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {sub.fileName} (v{sub.versionCount}) · {sub.uploadedBy}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          sub.status === 'late' ? 'text-red-700 font-semibold' : 'text-emerald-700'
                        }`}
                      >
                        {sub.reportDate}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
