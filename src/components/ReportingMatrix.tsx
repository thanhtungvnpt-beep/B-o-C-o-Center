import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  FileText,
  Info,
  Lock,
  Plus,
} from 'lucide-react';
import type {
  ReportPeriod,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultVendor,
} from '../types/vault';
import { getVendorShortBadge, ReportTypeIcon } from './VaultIcons';

interface ReportingMatrixProps {
  module: VaultModule;
  period: ReportPeriod;
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  periodKey: string;
  uploadProgressMap: Record<string, number>;
  allowedVendorId: string; // '' means all vendors allowed
  onDropFileToCell: (reportType: VaultReportType, vendor: VaultVendor, file: File) => void;
  onOpenSubmissionDetail: (
    submission: VaultSubmission,
    reportType: VaultReportType,
    vendor: VaultVendor
  ) => void;
  onOpenAdminAddReportType?: () => void;
}

function formatShortTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

export const ReportingMatrix: React.FC<ReportingMatrixProps> = ({
  module,
  period,
  vendors,
  reportTypes,
  submissions,
  periodKey,
  uploadProgressMap,
  allowedVendorId,
  onDropFileToCell,
  onOpenSubmissionDetail,
  onOpenAdminAddReportType,
}) => {
  const [dragCellKey, setDragCellKey] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const submissionLookup = new Map<string, VaultSubmission>();
  for (const s of submissions) {
    if (s.module === module && s.period === period && s.periodKey === periodKey) {
      submissionLookup.set(`${s.reportTypeId}__${s.vendorId}`, s);
    }
  }

  if (reportTypes.length === 0) {
    return (
      <div className="rounded-xl border border-blue-100 bg-white p-12 text-center shadow-xs">
        <p className="font-display text-base font-semibold text-slate-900">
          Chưa có loại báo cáo nào cho chu kỳ này
        </p>
        <p className="mt-1.5 text-sm text-slate-500">
          Quản trị viên có thể thêm loại báo cáo mới trong phần Cấu hình để tự động tạo hàng trong bảng.
        </p>
        {onOpenAdminAddReportType && (
          <button
            type="button"
            onClick={onOpenAdminAddReportType}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm loại báo cáo</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Main Reporting Matrix Container */}
      <div className="overflow-x-auto rounded-xl border border-[#D4E2F4] bg-white shadow-xs">
        <table className="w-full min-w-[1040px] border-collapse table-fixed">
          <thead>
            <tr className="bg-gradient-to-r from-[#0A1F44] via-[#0F2F63] to-[#0E2854] text-white">
              <th className="sticky left-0 z-20 w-[230px] border-r border-white/10 bg-[#0A1F44] px-4 py-3 text-left font-display text-sm font-semibold">
                Loại báo cáo
              </th>
              {vendors.map((vendor) => (
                <th
                  key={vendor.id}
                  className="border-r border-white/10 px-2 py-2.5 text-center last:border-r-0"
                >
                  <div className="flex flex-col items-center gap-1.5">
                    <span
                      style={{ backgroundColor: vendor.badgeColor }}
                      className="inline-flex h-6 min-w-[44px] items-center justify-center rounded-md px-2 text-[11px] font-bold tracking-wide text-white shadow-xs"
                    >
                      {getVendorShortBadge(vendor.code)}
                    </span>
                    <span className="truncate max-w-full text-[11px] font-semibold tracking-wide text-blue-50">
                      {vendor.code}
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E4EDF8]">
            {reportTypes.map((rt) => (
              <tr key={rt.id} className="transition-colors hover:bg-slate-50/40">
                {/* Report Type Column (Sticky Left) */}
                <td className="sticky left-0 z-10 border-r border-[#E4EDF8] bg-[#F8FBFF] px-4 py-3 align-middle">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-blue-100 shadow-2xs">
                      <ReportTypeIcon iconKey={rt.iconKey} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-[13px] font-semibold leading-snug text-slate-900">
                        {rt.name}
                      </p>
                      {rt.subLabel && (
                        <p className="truncate text-[11px] text-slate-500">({rt.subLabel})</p>
                      )}
                      <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                        Hạn: {rt.deadlineTime}
                      </p>
                    </div>
                  </div>
                </td>

                {/* Vendor Columns (Fixed Columns) */}
                {vendors.map((vendor) => {
                  const cellKey = `${rt.id}__${vendor.id}`;
                  const submission = submissionLookup.get(cellKey) ?? null;
                  const progress = uploadProgressMap[cellKey];
                  const isUploading = typeof progress === 'number';
                  const isDragging = dragCellKey === cellKey;
                  const canUploadToVendor = !allowedVendorId || allowedVendorId === vendor.id;

                  return (
                    <td
                      key={vendor.id}
                      className="border-r border-[#EBF2FA] p-2 align-middle last:border-r-0"
                    >
                      <input
                        ref={(el) => {
                          fileInputRefs.current[cellKey] = el;
                        }}
                        type="file"
                        accept=".pdf,.xlsx,.xls,.csv,.ods,.doc,.docx,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            onDropFileToCell(rt, vendor, file);
                            e.target.value = '';
                          }
                        }}
                        className="sr-only"
                      />

                      {isUploading ? (
                        <div className="flex h-[74px] flex-col items-center justify-center rounded-lg border border-blue-300 bg-blue-50 px-2 text-center">
                          <span className="text-[11px] font-semibold text-blue-700">
                            Đang tải... {progress}%
                          </span>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-200">
                            <div
                              className="h-full bg-blue-600 transition-all duration-150"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      ) : submission ? (
                        /* State 2 (Submitted) / Late */
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => onOpenSubmissionDetail(submission, rt, vendor)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onOpenSubmissionDetail(submission, rt, vendor);
                            }
                          }}
                          onDragEnter={(e) => {
                            if (!canUploadToVendor) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey(cellKey);
                          }}
                          onDragOver={(e) => {
                            if (!canUploadToVendor) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragCellKey !== cellKey) setDragCellKey(cellKey);
                          }}
                          onDragLeave={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey((c) => (c === cellKey ? null : c));
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey(null);
                            if (!canUploadToVendor) return;
                            const file = e.dataTransfer.files?.[0];
                            if (file) onDropFileToCell(rt, vendor, file);
                          }}
                          title={`${submission.fileName} — Nhấn để xem chi tiết hoặc thả file mới để cập nhật phiên bản`}
                          className={`group relative flex h-[74px] flex-col items-center justify-center rounded-lg border px-1.5 text-center transition-all cursor-pointer ${
                            isDragging
                              ? 'border-2 border-dashed border-blue-600 bg-blue-50'
                              : submission.status === 'late'
                                ? 'border-red-200 bg-red-50/70 hover:border-red-400 hover:bg-red-50'
                                : 'border-[#C6E8D4] bg-[#EDF8F2] hover:border-emerald-500 hover:bg-[#E2F4EA]'
                          }`}
                        >
                          {/* Status Badge Top-Right */}
                          <span
                            className={`absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-white shadow-2xs ${
                              submission.status === 'late' ? 'bg-red-600' : 'bg-[#16A34A]'
                            }`}
                          >
                            {submission.status === 'late' ? (
                              <AlertCircle className="h-2.5 w-2.5" aria-hidden="true" />
                            ) : (
                              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                            )}
                          </span>

                          {/* Report Book / Document Icon */}
                          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1D6FE8] text-white shadow-2xs">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </div>

                          {/* Timestamp & concise file label */}
                          <span className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-slate-800">
                            {formatShortTimestamp(submission.uploadedAt)}
                          </span>
                          <span className="w-full truncate text-[10px] text-slate-500 px-0.5">
                            {submission.fileName}
                          </span>
                        </div>
                      ) : (
                        /* State 1: Pending / Empty Drop Cell */
                        <div
                          role="button"
                          tabIndex={canUploadToVendor ? 0 : -1}
                          onClick={() => {
                            if (canUploadToVendor) fileInputRefs.current[cellKey]?.click();
                          }}
                          onKeyDown={(e) => {
                            if (canUploadToVendor && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              fileInputRefs.current[cellKey]?.click();
                            }
                          }}
                          onDragEnter={(e) => {
                            if (!canUploadToVendor) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey(cellKey);
                          }}
                          onDragOver={(e) => {
                            if (!canUploadToVendor) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragCellKey !== cellKey) setDragCellKey(cellKey);
                          }}
                          onDragLeave={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey((c) => (c === cellKey ? null : c));
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragCellKey(null);
                            if (!canUploadToVendor) return;
                            const file = e.dataTransfer.files?.[0];
                            if (file) onDropFileToCell(rt, vendor, file);
                          }}
                          className={`flex h-[74px] flex-col items-center justify-center rounded-lg border border-dashed px-1.5 text-center transition-all ${
                            !canUploadToVendor
                              ? 'border-slate-200 bg-slate-50/60 text-slate-400 cursor-not-allowed'
                              : isDragging
                                ? 'border-2 border-blue-600 bg-blue-50 text-blue-700 cursor-pointer'
                                : 'border-[#BFD3F2] bg-[#F7FAFF] text-blue-600 hover:border-blue-500 hover:bg-blue-50/70 cursor-pointer'
                          }`}
                        >
                          {canUploadToVendor ? (
                            <>
                              <Plus className="h-4 w-4 text-blue-600" aria-hidden="true" />
                              <span className="mt-1 text-[11px] font-medium text-blue-700 leading-tight">
                                {isDragging ? 'Thả file ngay' : 'Thả file vào đây'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                              <span className="mt-1 text-[10px] text-slate-400">Chưa nộp</span>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Guide & Legend Bar matching reference image */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2.5 text-slate-700">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span>
            <strong className="font-semibold text-slate-900">Hướng dẫn:</strong> Kéo thả file báo cáo vào ô tương ứng của từng Vendor và loại báo cáo.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white">
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
            </span>
            <span>Đã nộp</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white">
              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span>Chưa nộp</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white">
              <AlertCircle className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span>Nộp trễ</span>
          </span>
          <span className="inline-flex items-center gap-1.5 border-l border-slate-300 pl-3 text-blue-700">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xem chi tiết</span>
          </span>
        </div>
      </div>
    </div>
  );
};
