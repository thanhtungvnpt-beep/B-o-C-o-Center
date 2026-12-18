import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ExcelAnalysisResult, ParsedWorkbook } from '../types/excel';
import type {
  VaultReportType,
  VaultSubmission,
  VaultSubmissionVersion,
  VaultVendor,
} from '../types/vault';
import { buildWorkbookApiPayload, parseWorkbookBuffer } from '../utils/excelParser';

interface ReportDetailModalProps {
  submission: VaultSubmission | null;
  reportType: VaultReportType | null;
  vendor: VaultVendor | null;
  versions: VaultSubmissionVersion[];
  isLoadingVersions: boolean;
  canUpload: boolean;
  onClose: () => void;
  onUploadNewVersion: (file: File, note?: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTimeVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function createDemoExcelBuffer(
  submission: VaultSubmission,
  reportType: VaultReportType,
  vendor: VaultVendor
): ArrayBuffer {
  const rows = [
    ['Đơn vị', 'Loại báo cáo', 'Ngày báo cáo', 'Thiết bị / Line', 'Trạng thái', 'Hiệu suất (%)', 'Ghi chú'],
    [vendor.code, reportType.name, submission.reportDate, 'Line 01 - CNC-01', 'Hoạt động bình thường', 96.4, 'Đạt kế hoạch'],
    [vendor.code, reportType.name, submission.reportDate, 'Line 01 - CNC-02', 'Hoạt động bình thường', 94.8, 'Kiểm tra định kỳ'],
    [vendor.code, reportType.name, submission.reportDate, 'Line 02 - Press-04', 'Bảo trì nhẹ 15p', 89.2, 'Đã xử lý xong'],
    [vendor.code, reportType.name, submission.reportDate, 'Line 03 - Auto-07', 'Hoạt động bình thường', 98.1, 'Ổn định'],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Bao_cao');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export const ReportDetailModal: React.FC<ReportDetailModalProps> = ({
  submission,
  reportType,
  vendor,
  versions,
  isLoadingVersions,
  canUpload,
  onClose,
  onUploadNewVersion,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeVersionUrl, setActiveVersionUrl] = useState<string>('');
  const [activeVersionName, setActiveVersionName] = useState<string>('');
  const [activeVersionMime, setActiveVersionMime] = useState<string>('');
  const [parsedPreview, setParsedPreview] = useState<ParsedWorkbook | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [isUploadingVersion, setIsUploadingVersion] = useState(false);
  const [versionNote, setVersionNote] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState<ExcelAnalysisResult | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!submission) return;
    setActiveVersionUrl(submission.fileUrl);
    setActiveVersionName(submission.fileName);
    setActiveVersionMime(submission.mimeType);
    setAiAnalysis(null);
    setAiError(null);
    setVersionNote('');
  }, [submission]);

  useEffect(() => {
    if (!submission || !reportType || !vendor || !activeVersionName) return;
    const lower = activeVersionName.toLowerCase();
    const isExcel =
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv') ||
      lower.endsWith('.ods');

    if (!isExcel) {
      setParsedPreview(null);
      setPreviewError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingPreview(true);
    setPreviewError(null);

    const loadExcel = async () => {
      try {
        let buf: ArrayBuffer;
        if (activeVersionUrl.startsWith('demo://')) {
          buf = createDemoExcelBuffer(submission, reportType, vendor);
        } else {
          const res = await fetch(activeVersionUrl);
          if (!res.ok) throw new Error('Không thể tải nội dung file Excel để xem trước.');
          buf = await res.arrayBuffer();
        }
        if (cancelled) return;
        const parsed = parseWorkbookBuffer(buf, activeVersionName, buf.byteLength);
        setParsedPreview(parsed);
      } catch (err) {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : 'Lỗi đọc file xem trước.');
        }
      } finally {
        if (!cancelled) setIsLoadingPreview(false);
      }
    };

    void loadExcel();
    return () => {
      cancelled = true;
    };
  }, [submission, reportType, vendor, activeVersionUrl, activeVersionName]);

  if (!submission || !reportType || !vendor) return null;

  const lowerName = activeVersionName.toLowerCase();
  const isImage =
    activeVersionMime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/.test(lowerName);
  const isPdf = activeVersionMime === 'application/pdf' || lowerName.endsWith('.pdf');
  const isExcel =
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.ods');

  const handleDownload = (url: string, fileName: string) => {
    if (url.startsWith('demo://')) {
      const buf = createDemoExcelBuffer(submission, reportType, vendor);
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
      return;
    }

    const a = document.createElement('a');
    a.href = `${url}?download=1`;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleRunAiSummary = async () => {
    if (!parsedPreview) return;
    setIsAnalyzingAi(true);
    setAiError(null);
    try {
      const payload = buildWorkbookApiPayload(parsedPreview, 0);
      const res = await fetch('/api/excel/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbook: payload,
          slotContext: {
            title: `${reportType.name} — ${vendor.code}`,
            description: reportType.description,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Không thể phân tích bằng AI.');
      setAiAnalysis(data.analysis as ExcelAnalysisResult);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi kết nối AI.');
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleNewVersionFile = async (file: File) => {
    setIsUploadingVersion(true);
    try {
      await onUploadNewVersion(file, versionNote);
      setVersionNote('');
    } finally {
      setIsUploadingVersion(false);
    }
  };

  const previewSheet = parsedPreview?.sheets[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-detail-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-[#0A1F44] px-6 py-4 text-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
              <span
                style={{ backgroundColor: vendor.badgeColor }}
                className="rounded px-2 py-0.5 text-[11px] font-bold text-white"
              >
                {vendor.code}
              </span>
              <span>{reportType.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{submission.reportDate}</span>
            </div>
            <h2
              id="report-detail-title"
              className="mt-1 truncate font-display text-base font-semibold text-white"
            >
              {activeVersionName}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownload(activeVersionUrl, activeVersionName)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải xuống</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-blue-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Left: Metadata Strip + File Preview */}
          <div className="flex flex-col overflow-y-auto border-b border-slate-200 p-5 lg:border-b-0 lg:border-r space-y-4">
            {/* Metadata Grid */}
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-slate-500">Trạng thái kiểm soát</dt>
                <dd className="mt-1 font-semibold">
                  {submission.status === 'late' ? (
                    <span className="inline-flex items-center gap-1 text-red-700">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Nộp trễ (Hạn {reportType.deadlineTime})</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đã nộp đúng hạn</span>
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Người gửi</dt>
                <dd className="mt-1 font-medium text-slate-900">{submission.uploadedBy}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Thời gian gửi</dt>
                <dd className="mt-1 font-mono tabular-nums text-slate-800">
                  {formatDateTimeVi(submission.uploadedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Dung lượng / Phiên bản</dt>
                <dd className="mt-1 font-mono tabular-nums text-slate-800">
                  {formatBytes(submission.fileSize)} · v{submission.versionCount}
                  {submission.isDuplicate ? ' (Cập nhật đè)' : ''}
                </dd>
              </div>
            </dl>

            {/* Preview Area */}
            <div className="flex flex-1 flex-col rounded-lg border border-slate-200 bg-white overflow-hidden min-h-[300px]">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-700">
                  Xem trước tài liệu ({activeVersionName})
                </span>
                {isExcel && parsedPreview && (
                  <button
                    type="button"
                    onClick={() => void handleRunAiSummary()}
                    disabled={isAnalyzingAi}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{isAnalyzingAi ? 'AI đang đọc...' : 'AI tóm tắt bảng'}</span>
                  </button>
                )}
              </div>

              {aiError && (
                <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
                  {aiError}
                </div>
              )}

              {aiAnalysis && (
                <div className="border-b border-blue-100 bg-blue-50/50 p-4 text-xs space-y-2">
                  <p className="font-semibold text-blue-900">
                    Tóm tắt AI ({aiAnalysis.documentType}):
                  </p>
                  <p className="leading-relaxed text-slate-700">{aiAnalysis.summary}</p>
                  {aiAnalysis.keyInsights.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {aiAnalysis.keyInsights.slice(0, 3).map((ins, i) => (
                        <li key={i}>
                          <strong className="font-semibold">{ins.title}:</strong> {ins.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-auto">
                {isLoadingPreview ? (
                  <div className="flex h-56 items-center justify-center text-xs text-slate-500">
                    Đang tải nội dung xem trước...
                  </div>
                ) : previewError ? (
                  <div className="p-6 text-center text-xs text-red-700">{previewError}</div>
                ) : isImage && !activeVersionUrl.startsWith('demo://') ? (
                  <div className="flex items-center justify-center bg-slate-100 p-4">
                    <img
                      src={activeVersionUrl}
                      alt={activeVersionName}
                      className="max-h-[420px] rounded border border-slate-200 object-contain"
                    />
                  </div>
                ) : isPdf && !activeVersionUrl.startsWith('demo://') ? (
                  <iframe
                    title={`PDF Preview - ${activeVersionName}`}
                    src={activeVersionUrl}
                    className="h-[440px] w-full border-0"
                  />
                ) : isExcel && previewSheet ? (
                  <table className="min-w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200">
                        <th className="border-r border-slate-200 px-2.5 py-2 font-mono text-slate-400">
                          #
                        </th>
                        {previewSheet.headers.map((h, i) => (
                          <th
                            key={i}
                            className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 whitespace-nowrap"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewSheet.rows.slice(0, 60).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-blue-50/30">
                          <td className="border-r border-slate-100 bg-slate-50 px-2.5 py-1.5 font-mono tabular-nums text-slate-400">
                            {rIdx + 1}
                          </td>
                          {previewSheet.headers.map((_, cIdx) => {
                            const val = row[cIdx];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={cIdx}
                                className={`border-r border-slate-100 px-3 py-1.5 whitespace-nowrap ${
                                  isNum ? 'text-right font-mono tabular-nums' : ''
                                }`}
                              >
                                {val === null || val === undefined ? '—' : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="flex h-56 flex-col items-center justify-center p-6 text-center">
                    <FileText className="h-10 w-10 text-blue-500" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-slate-800">{activeVersionName}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Tệp Word/tài liệu sẵn sàng tải xuống để xem đầy đủ định dạng.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Version History + Upload New Version */}
          <div className="flex flex-col bg-slate-50/60 overflow-hidden">
            {canUpload && (
              <div className="border-b border-slate-200 bg-white p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800">
                  Nộp phiên bản mới (giữ nguyên lịch sử cũ)
                </p>
                <input
                  type="text"
                  value={versionNote}
                  onChange={(e) => setVersionNote(e.target.value)}
                  placeholder="Ghi chú thay đổi (tuỳ chọn)..."
                  maxLength={200}
                  className="h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-blue-600 focus:outline-none"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.ods,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleNewVersionFile(f);
                      e.target.value = '';
                    }
                  }}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingVersion}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-blue-400 bg-blue-50/60 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100/70 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isUploadingVersion ? 'Đang tải phiên bản mới...' : 'Chọn file cập nhật phiên bản'}
                  </span>
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <History className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                <span>Lịch sử phiên bản ({versions.length})</span>
              </div>

              {isLoadingVersions ? (
                <div className="space-y-2">
                  <div className="h-16 animate-pulse rounded-lg bg-slate-200/70" />
                  <div className="h-16 animate-pulse rounded-lg bg-slate-200/70" />
                </div>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((ver) => {
                    const isSelected =
                      activeVersionUrl === ver.fileUrl && activeVersionName === ver.fileName;
                    return (
                      <div
                        key={ver.id}
                        className={`rounded-lg border p-3 text-xs transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/60'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            Phiên bản v{ver.versionNumber}
                          </span>
                          <span
                            className={`font-medium ${
                              ver.status === 'late' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {ver.status === 'late' ? 'Nộp trễ' : 'Đúng hạn'}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-medium text-slate-800">{ver.fileName}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {ver.uploadedBy} · {formatDateTimeVi(ver.createdAt)}
                        </p>
                        {ver.note && (
                          <p className="mt-1 text-[11px] italic text-slate-600">"{ver.note}"</p>
                        )}
                        <div className="mt-2 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveVersionUrl(ver.fileUrl);
                              setActiveVersionName(ver.fileName);
                              setActiveVersionMime(ver.mimeType);
                            }}
                            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
                          >
                            <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
                            <span>Xem</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(ver.fileUrl, ver.fileName)}
                            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline cursor-pointer"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>Tải</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
