import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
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
      <div className="border border-[#C9C1B0] bg-[#FCF9F2] p-10 text-center">
        <p className="font-editorial text-lg font-bold text-[#0B1D39]">
          Chưa có loại báo cáo nào cho chu kỳ này
        </p>
        <p className="mt-1 text-xs text-[#524D44]">
          Quản trị viên có thể thêm hạng mục báo cáo mới trong phần Reports (Admin) để tạo hàng mới trên bảng.
        </p>
        {onOpenAdminAddReportType && (
          <button
            type="button"
            onClick={onOpenAdminAddReportType}
            className="mt-4 inline-flex items-center gap-1.5 bg-[#0B1D39] px-4 py-2 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm loại báo cáo</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Main Reporting Matrix Container */}
      <div className="overflow-x-auto border border-[#1A1A1A] bg-[#FCF9F2]">
        <table className="w-full min-w-[1040px] border-collapse table-fixed">
          <thead>
            <tr className="bg-[#0B1D39] text-[#FCF9F2]">
              <th className="sticky left-0 z-20 w-[236px] border-r border-white/20 bg-[#0B1D39] px-3.5 py-2.5 text-left font-editorial text-sm font-bold tracking-wide">
                LOẠI BÁO CÁO
              </th>
              {vendors.map((vendor) => (
                <th
                  key={vendor.id}
                  className="border-r border-white/15 px-2 py-2.5 text-center last:border-r-0"
                >
                  <span className="block truncate font-mono text-xs font-bold tracking-wider text-[#FCF9F2]">
                    {vendor.code}
                  </span>
                  {vendor.isCentral && (
                    <span className="block font-mono text-[9px] tracking-widest text-[#FDE68A]">
                      CENTRAL
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#C9C1B0]">
            {reportTypes.map((rt) => (
              <tr key={rt.id} className="transition-colors hover:bg-[#F3EDE0]/50">
                {/* Report Type Column (Sticky Left) */}
                <td className="sticky left-0 z-10 border-r border-[#C9C1B0] bg-[#EFE9DC] px-3.5 py-2.5 align-middle">
                  <p className="font-editorial text-[13.5px] font-bold leading-snug text-[#1A1A1A]">
                    {rt.name}
                  </p>
                  {rt.subLabel && (
                    <p className="truncate text-[11px] text-[#524D44]">{rt.subLabel}</p>
                  )}
                  <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#524D44]">
                    Hạn nộp: {rt.deadlineTime}
                  </p>
                </td>

                {/* Vendor Columns (Fixed Vertical Columns) */}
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
                      className="border-r border-[#D6CFC0] p-1.5 align-middle last:border-r-0"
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
                        <div className="flex h-[68px] flex-col items-center justify-center border border-[#0B1D39] bg-[#EFE9DC] px-2 text-center">
                          <span className="font-mono text-[10px] font-bold tabular-nums text-[#0B1D39]">
                            ĐANG TẢI {progress}%
                          </span>
                          <div className="mt-1.5 h-1.5 w-full bg-[#D6CFC0]">
                            <div
                              className="h-full bg-[#0B1D39] transition-all duration-150"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      ) : submission ? (
                        /* SUBMITTED or LATE STATE (Compact Newspaper Entry) */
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
                          title={`${submission.fileName} — Nhấn để xem chi tiết hoặc thả file mới để cập nhật`}
                          className={`relative flex h-[68px] flex-col justify-between border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                            isDragging
                              ? 'border-2 border-dashed border-[#0B1D39] bg-[#EFE9DC]'
                              : submission.status === 'late'
                                ? 'border-[#FCA5A5] bg-[#FEF2F2] hover:border-[#B91C1C]'
                                : 'border-[#86EFAC] bg-[#F1F8F3] hover:border-[#15803D]'
                          }`}
                        >
                          {/* Top row: Book Icon + Status Indicator */}
                          <div className="flex items-center justify-between gap-1">
                            <BookOpen
                              className={`h-3.5 w-3.5 shrink-0 ${
                                submission.status === 'late'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#0B1D39]'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`inline-flex items-center gap-0.5 px-1 py-0.5 font-mono text-[9px] font-bold text-white ${
                                submission.status === 'late' ? 'bg-[#B91C1C]' : 'bg-[#15803D]'
                              }`}
                            >
                              {submission.status === 'late' ? (
                                <>
                                  <AlertCircle className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>TRỄ</span>
                                </>
                              ) : (
                                <>
                                  <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                                  <span>ĐẠT</span>
                                </>
                              )}
                            </span>
                          </div>

                          {/* Middle: Filename */}
                          <p className="truncate font-mono text-[10px] font-semibold text-[#1A1A1A]">
                            {submission.fileName}
                          </p>

                          {/* Bottom: Upload Date & Time + Version */}
                          <div className="flex items-center justify-between font-mono text-[9.5px] tabular-nums text-[#524D44]">
                            <span>{formatShortTimestamp(submission.uploadedAt)}</span>
                            {submission.versionCount > 1 && (
                              <span className="font-bold text-[#0B1D39]">
                                v{submission.versionCount}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* EMPTY STATE (Compact Newspaper Drop Zone) */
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
                          className={`flex h-[68px] flex-col items-center justify-center border border-dashed px-1.5 text-center transition-colors ${
                            !canUploadToVendor
                              ? 'border-[#D6CFC0] bg-[#F4EFE4] text-[#8D8576] cursor-not-allowed'
                              : isDragging
                                ? 'border-2 border-[#0B1D39] bg-[#EFE9DC] text-[#0B1D39] cursor-pointer'
                                : 'border-[#A89F8D] bg-[#FBF8F1] text-[#423E37] hover:border-[#0B1D39] hover:bg-[#F3EDE0] cursor-pointer'
                          }`}
                        >
                          {canUploadToVendor ? (
                            <>
                              <Plus className="h-3.5 w-3.5 text-[#0B1D39]" aria-hidden="true" />
                              <span className="mt-1 font-mono text-[9px] font-bold leading-tight tracking-tight text-[#1A1A1A]">
                                {isDragging ? 'THẢ FILE NGAY' : 'THẢ FILE BÁO CÁO VÀO ĐÂY'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3 text-[#8D8576]" aria-hidden="true" />
                              <span className="mt-1 font-mono text-[9px] text-[#8D8576]">
                                CHƯA NỘP
                              </span>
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

      {/* Editorial Legend & Instructions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#C9C1B0] bg-[#EFE9DC] px-4 py-2 text-xs text-[#2E2A24]">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-[#0B1D39]" aria-hidden="true" />
          <span>
            <strong>Quy trình nộp:</strong> Chọn chu kỳ → Tìm cột Vendor & hàng báo cáo → Kéo thả file (PDF, Excel, Word, Ảnh) vào ô.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ĐÚNG HẠN</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B45309] font-semibold">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CHƯA NỘP</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-semibold">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>NỘP TRỄ</span>
          </span>
        </div>
      </div>
    </div>
  );
};
