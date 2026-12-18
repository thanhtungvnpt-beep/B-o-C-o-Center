import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { ExcelAnalysisResult } from '../types/excel';
import type {
  ReportPeriod,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultVendor,
  VdrNavTab,
} from '../types/vault';
import { buildWorkbookApiPayload, parseWorkbookBuffer } from '../utils/excelParser';

const MODULE_TITLES: Record<
  VaultModule,
  { kicker: string; title: string; subtitle: string }
> = {
  EQM: {
    kicker: 'VDR 360° · REPORT CENTER · EQUIPMENT & MAINTENANCE',
    title: 'EQM – EQUIPMENT MANAGEMENT',
    subtitle: 'Quản lý báo cáo tình trạng máy móc, sự cố, bảo trì định kỳ và hiệu suất OEE của SEV & 7 Vendor.',
  },
  PRODUCTION: {
    kicker: 'VDR 360° · REPORT CENTER · MANUFACTURING OPERATIONS',
    title: 'PRODUCTION – MANUFACTURING VAULT',
    subtitle: 'Theo dõi sản lượng theo ca, kế hoạch sản xuất và tồn bán thành phẩm của SEV & 7 Vendor.',
  },
  QUALITY: {
    kicker: 'VDR 360° · REPORT CENTER · QUALITY ASSURANCE',
    title: 'QUALITY – INSPECTION & DEFECT VAULT',
    subtitle: 'Lưu trữ và kiểm soát báo cáo IQC, OQC và tỷ lệ lỗi PPM toàn chuỗi cung ứng.',
  },
};

function formatBroadsheetDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
    .format(d)
    .toUpperCase();
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

interface VendorDailyFrontPageProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  selectedDate: string;
  isCloudMode: boolean;
  onNavigate: (tab: VdrNavTab, opts?: { period?: ReportPeriod; vendorId?: string }) => void;
  onOpenSubmission: (sub: VaultSubmission) => void;
}

export const VendorDailyFrontPage: React.FC<VendorDailyFrontPageProps> = ({
  vendors,
  reportTypes,
  submissions,
  selectedDate,
  isCloudMode,
  onNavigate,
  onOpenSubmission,
}) => {
  const activeVendors = useMemo(
    () => vendors.filter((v) => v.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [vendors]
  );

  const dailyTypes = useMemo(
    () => reportTypes.filter((rt) => rt.period === 'DAILY' && !rt.isHidden),
    [reportTypes]
  );

  const eqmDailyTypes = useMemo(
    () => dailyTypes.filter((rt) => rt.module === 'EQM'),
    [dailyTypes]
  );

  const dailySubs = useMemo(
    () => submissions.filter((s) => s.period === 'DAILY' && s.periodKey === selectedDate),
    [submissions, selectedDate]
  );

  // KPI calculation
  const kpi = useMemo(() => {
    const expectedTotal = dailyTypes.length * activeVendors.length;
    const matched = dailySubs.filter((s) => dailyTypes.some((rt) => rt.id === s.reportTypeId));
    const onTime = matched.filter((s) => s.status === 'submitted').length;
    const late = matched.filter((s) => s.status === 'late').length;
    const missing = Math.max(0, expectedTotal - matched.length);
    const completionPct =
      expectedTotal > 0 ? Math.round((matched.length / expectedTotal) * 100) : 0;
    const onTimePct =
      matched.length > 0 ? Math.round((onTime / matched.length) * 100) : 0;

    return {
      expectedTotal,
      submittedCount: matched.length,
      onTime,
      late,
      missing,
      completionPct,
      onTimePct,
    };
  }, [dailyTypes, activeVendors.length, dailySubs]);

  // 7 Vendor (+ SEV) at a glance for EQM Daily
  const vendorGlance = useMemo(() => {
    const targetTypes = eqmDailyTypes.length > 0 ? eqmDailyTypes : dailyTypes;
    return activeVendors.map((v) => {
      const subs = dailySubs.filter(
        (s) => s.vendorId === v.id && targetTypes.some((rt) => rt.id === s.reportTypeId)
      );
      const lateCount = subs.filter((s) => s.status === 'late').length;
      const done = subs.length;
      const total = targetTypes.length;
      let health: 'green' | 'yellow' | 'red' = 'yellow';
      let label = 'Đang chờ';
      if (total > 0 && done >= total && lateCount === 0) {
        health = 'green';
        label = 'Đủ báo cáo';
      } else if (lateCount > 0 || done === 0) {
        health = lateCount > 0 ? 'red' : 'yellow';
        label = lateCount > 0 ? `Trễ (${lateCount})` : `Thiếu ${total - done}`;
      } else {
        health = 'yellow';
        label = `Thiếu ${total - done}`;
      }
      return { vendor: v, done, total, lateCount, health, label };
    });
  }, [activeVendors, eqmDailyTypes, dailyTypes, dailySubs]);

  // AI Warning Center entries (real missing & late items)
  const warnings = useMemo(() => {
    const list: {
      id: string;
      severity: 'red' | 'yellow';
      vendorCode: string;
      vendorId: string;
      reportName: string;
      module: VaultModule;
      detail: string;
    }[] = [];

    for (const rt of eqmDailyTypes) {
      for (const v of activeVendors) {
        const sub = dailySubs.find((s) => s.reportTypeId === rt.id && s.vendorId === v.id);
        if (!sub) {
          list.push({
            id: `w_miss_${rt.id}_${v.id}`,
            severity: 'yellow',
            vendorCode: v.code,
            vendorId: v.id,
            reportName: rt.name,
            module: rt.module,
            detail: `Chưa nộp · Hạn ${rt.deadlineTime}`,
          });
        } else if (sub.status === 'late') {
          list.push({
            id: `w_late_${sub.id}`,
            severity: 'red',
            vendorCode: v.code,
            vendorId: v.id,
            reportName: rt.name,
            module: rt.module,
            detail: `Nộp trễ lúc ${formatShortTime(sub.uploadedAt)}`,
          });
        }
      }
    }
    return list;
  }, [eqmDailyTypes, activeVendors, dailySubs]);

  // Latest dispatches from actual submissions
  const latestDispatches = useMemo(() => {
    const vMap = new Map(vendors.map((v) => [v.id, v]));
    const rtMap = new Map(reportTypes.map((r) => [r.id, r]));
    return submissions.slice(0, 5).map((sub) => ({
      sub,
      vendor: vMap.get(sub.vendorId),
      rt: rtMap.get(sub.reportTypeId),
    }));
  }, [submissions, vendors, reportTypes]);

  const tickerText = useMemo(() => {
    const parts = [
      `EQM DAILY: ${kpi.submittedCount}/${kpi.expectedTotal} báo cáo đã ghi nhận (${kpi.completionPct}%)`,
      `CÒN THIẾU: ${kpi.missing} ô báo cáo trên toàn chuỗi SEV & 7 Vendor`,
      kpi.late > 0 ? `CẢNH BÁO TRỄ HẠN: ${kpi.late} báo cáo nộp sau giờ quy định` : 'KHÔNG CÓ BÁO CÁO NỘP TRỄ',
      `TỔNG ĐƠN VỊ HOẠT ĐỘNG: ${activeVendors.length}/8`,
    ];
    return parts.join('   •   ');
  }, [kpi, activeVendors.length]);

  return (
    <div className="space-y-4">
      {/* Classic Newspaper Masthead */}
      <section className="border-t-2 border-b-2 border-[#1A1A1A] bg-[#FCF9F2] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C9C1B0] pb-2 font-mono text-[11px] tracking-wider text-[#524D44]">
          <span>VDR 360° MODULE · SEV & 7 VENDORS EDITION</span>
          <span>{formatBroadsheetDate(selectedDate)}</span>
          <span>
            {isCloudMode ? 'CLOUD VAULT · SYNCED' : 'DEMO EDITION · LOCAL WORKSPACE'}
          </span>
        </div>

        <div className="py-3 text-center">
          <h1 className="font-editorial text-4xl font-extrabold tracking-tight text-[#0B1D39] sm:text-5xl">
            REPORT CENTER
          </h1>
          <div className="mt-2 flex items-center justify-center gap-3">
            <span className="h-px flex-1 max-w-[140px] bg-[#1A1A1A]" />
            <p className="font-mono text-xs font-semibold tracking-[0.22em] text-[#1A1A1A] uppercase">
              VDR 360° · THE 7-VENDOR BUSINESS CHRONICLE
            </p>
            <span className="h-px flex-1 max-w-[140px] bg-[#1A1A1A]" />
          </div>
        </div>

        {/* Breaking News Ticker */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1A1A] bg-[#0B1D39] px-3 py-1.5 text-xs text-[#FCF9F2]">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="shrink-0 bg-[#B91C1C] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
              BREAKING NEWS
            </span>
            <p className="truncate font-mono text-[11px] tabular-nums text-[#F3EAD8]">
              {tickerText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('EQM', { period: 'DAILY' })}
            className="shrink-0 font-mono text-[11px] font-semibold text-[#FDE68A] hover:underline cursor-pointer"
          >
            MỞ BẢNG EQM →
          </button>
        </div>
      </section>

      {/* Main Broadsheet 3-Column Layout */}
      <div className="grid grid-cols-1 gap-0 border border-[#C9C1B0] bg-[#FCF9F2] lg:grid-cols-12">
        {/* Left/Center Columns (8/12): Lead Story + Highlights + Latest Wire */}
        <div className="border-b border-[#C9C1B0] p-5 lg:col-span-8 lg:border-b-0 lg:border-r space-y-5">
          {/* Main Headline Lead Story */}
          <article className="border-b border-[#C9C1B0] pb-5">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#0B1D39] uppercase">
              TRANG NHẤT · BÁO CÁO ĐIỀU HÀNH SẢN XUẤT & THIẾT BỊ
            </p>
            <h2 className="mt-1.5 font-editorial text-2xl font-bold leading-tight text-[#1A1A1A] sm:text-3xl">
              SEV & 7 Vendor Duy Trì Kiểm Soát Thiết Bị EQM: Nộp Đủ & Đúng Chu Kỳ Qua Kho Lưu Trữ Tập Trung
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#423E37]">
              Toàn bộ 8 đơn vị (SEV Central cùng KHV, DAAL, DREAM TECH, KTECH, HSTEC, HOJEONGB và HOJEONG VINA) nộp trực tiếp báo cáo theo giờ, ngày, tuần, tháng vào ma trận tài liệu thống nhất. Hệ thống tự động đối chiếu hạn nộp, lưu lịch sử phiên bản và cảnh báo thiếu báo cáo theo thời gian thực.
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('EQM', { period: 'DAILY' })}
                className="inline-flex items-center gap-1.5 bg-[#0B1D39] px-4 py-2 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] cursor-pointer"
              >
                <span>Vào EQM – Equipment Management</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('CONTROL_TOWER')}
                className="inline-flex items-center gap-1.5 border border-[#1A1A1A] bg-[#F6F2E9] px-3.5 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#EFE9DC] cursor-pointer"
              >
                <span>Control Tower</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('REPORTS')}
                className="inline-flex items-center gap-1.5 border border-[#C9C1B0] px-3.5 py-2 text-xs font-medium text-[#423E37] hover:bg-[#EFE9DC] cursor-pointer"
              >
                <span>Cấu hình danh mục (Admin)</span>
              </button>
            </div>
          </article>

          {/* Daily Business Highlights */}
          <section className="border-b border-[#C9C1B0] pb-5">
            <div className="bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
              DAILY BUSINESS HIGHLIGHTS · TIÊU ĐIỂM TRONG NGÀY
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3 md:divide-x md:divide-[#D6CFC0]">
              <div className="md:pr-3">
                <p className="font-mono text-[10px] font-bold text-[#0B1D39] uppercase">
                  01 · EQM EQUIPMENT
                </p>
                <h3 className="mt-1 font-editorial text-base font-bold text-[#1A1A1A]">
                  Tình trạng máy móc & Bảo trì
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#524D44]">
                  4 hạng mục chuẩn (Machine Status, Incident, Maintenance, Performance) đang mở nhận file từ 8 đơn vị.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('EQM', { period: 'DAILY' })}
                  className="mt-2 font-mono text-[11px] font-semibold text-[#0B1D39] underline cursor-pointer"
                >
                  Xem bảng EQM →
                </button>
              </div>

              <div className="md:px-3">
                <p className="font-mono text-[10px] font-bold text-[#15803D] uppercase">
                  02 · PRODUCTION
                </p>
                <h3 className="mt-1 font-editorial text-base font-bold text-[#1A1A1A]">
                  Sản lượng & Tồn bán thành phẩm
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#524D44]">
                  Theo dõi kế hoạch vs thực tế theo từng line sản xuất và lượng WIP chuyển ca giữa các công đoạn.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('PRODUCTION', { period: 'DAILY' })}
                  className="mt-2 font-mono text-[11px] font-semibold text-[#0B1D39] underline cursor-pointer"
                >
                  Xem bảng Sản xuất →
                </button>
              </div>

              <div className="md:pl-3">
                <p className="font-mono text-[10px] font-bold text-[#B45309] uppercase">
                  03 · QUALITY
                </p>
                <h3 className="mt-1 font-editorial text-base font-bold text-[#1A1A1A]">
                  Kiểm soát IQC / OQC & PPM
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#524D44]">
                  Ghi nhận lô nguyên vật liệu đầu vào và báo cáo ngoại quan thành phẩm từ các Vendor cung ứng.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('QUALITY', { period: 'DAILY' })}
                  className="mt-2 font-mono text-[11px] font-semibold text-[#0B1D39] underline cursor-pointer"
                >
                  Xem bảng Chất lượng →
                </button>
              </div>
            </div>
          </section>

          {/* Latest Production, EQM and Quality News */}
          <section>
            <div className="flex items-center justify-between bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
              <span>LATEST PRODUCTION, EQM & QUALITY DISPATCHES</span>
              <span className="font-mono font-normal text-[#D6CFC0]">MỚI CẬP NHẬT</span>
            </div>
            <div className="divide-y divide-[#D6CFC0] border-x border-b border-[#D6CFC0]">
              {latestDispatches.length === 0 ? (
                <div className="p-4 text-xs text-[#524D44]">
                  Chưa có báo cáo nào được nộp trong kỳ này.
                </div>
              ) : (
                latestDispatches.map(({ sub, vendor, rt }) => (
                  <div
                    key={sub.id}
                    onClick={() => onOpenSubmission(sub)}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-[#EFE9DC]/60 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white ${
                          sub.module === 'EQM'
                            ? 'bg-[#0B1D39]'
                            : sub.module === 'PRODUCTION'
                              ? 'bg-[#15803D]'
                              : 'bg-[#B45309]'
                        }`}
                      >
                        {sub.module}
                      </span>
                      <span className="font-bold text-[#1A1A1A]">
                        {vendor?.code || sub.vendorId}
                      </span>
                      <span className="truncate text-[#423E37]">
                        nộp <strong>{rt?.name || sub.reportTypeId}</strong> ({sub.fileName})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                      <span
                        className={
                          sub.status === 'late'
                            ? 'font-bold text-[#B91C1C]'
                            : 'font-semibold text-[#15803D]'
                        }
                      >
                        {sub.status === 'late' ? 'LATE' : 'ON TIME'}
                      </span>
                      <span className="text-[#524D44]">{formatShortTime(sub.uploadedAt)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column (4/12): Group KPI Today + 7 Vendor at a Glance + AI Warning Center */}
        <div className="p-5 lg:col-span-4 space-y-5 bg-[#F9F5EC]">
          {/* Group KPI Today */}
          <section>
            <div className="bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
              GROUP KPI TODAY · CHỈ SỐ TRONG NGÀY
            </div>
            <div className="grid grid-cols-2 border-x border-b border-[#C9C1B0] bg-[#FCF9F2]">
              <div className="border-r border-b border-[#D6CFC0] p-3">
                <p className="font-mono text-[10px] text-[#524D44] uppercase">Hoàn thành</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0B1D39]">
                  {kpi.completionPct}%
                </p>
                <p className="font-mono text-[10px] text-[#524D44] tabular-nums">
                  {kpi.submittedCount}/{kpi.expectedTotal} báo cáo
                </p>
              </div>
              <div className="border-b border-[#D6CFC0] p-3">
                <p className="font-mono text-[10px] text-[#524D44] uppercase">Đúng hạn</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#15803D]">
                  {kpi.onTimePct}%
                </p>
                <p className="font-mono text-[10px] text-[#524D44] tabular-nums">
                  {kpi.onTime} đúng giờ · {kpi.late} trễ
                </p>
              </div>
              <div className="border-r border-[#D6CFC0] p-3">
                <p className="font-mono text-[10px] text-[#524D44] uppercase">Đơn vị</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#1A1A1A]">
                  {activeVendors.length} / 8
                </p>
                <p className="text-[10px] text-[#524D44]">SEV + 7 Vendor</p>
              </div>
              <div className="p-3">
                <p className="font-mono text-[10px] text-[#524D44] uppercase">Còn thiếu</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B45309]">
                  {kpi.missing}
                </p>
                <p className="text-[10px] text-[#524D44]">Ô chờ tải lên</p>
              </div>
            </div>
          </section>

          {/* 7 Vendor at a Glance */}
          <section>
            <div className="flex items-center justify-between bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
              <span>7 VENDOR AT A GLANCE (EQM)</span>
              <span className="font-mono text-[10px] text-[#D6CFC0]">ĐÃ NỘP</span>
            </div>
            <div className="border-x border-b border-[#C9C1B0] bg-[#FCF9F2] divide-y divide-[#DFD8C8]">
              {vendorGlance.map((row) => (
                <button
                  key={row.vendor.id}
                  type="button"
                  onClick={() =>
                    onNavigate('EQM', { period: 'DAILY', vendorId: row.vendor.id })
                  }
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#EFE9DC] cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        row.health === 'green'
                          ? 'bg-[#15803D]'
                          : row.health === 'red'
                            ? 'bg-[#B91C1C]'
                            : 'bg-[#D97706]'
                      }`}
                    />
                    <span className="font-bold text-[#1A1A1A] truncate">
                      {row.vendor.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] tabular-nums">
                    <span className="text-[#524D44]">
                      {row.done}/{row.total}
                    </span>
                    <span
                      className={`font-semibold ${
                        row.health === 'green'
                          ? 'text-[#15803D]'
                          : row.health === 'red'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {row.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* AI Warning Center */}
          <section>
            <div className="flex items-center justify-between bg-[#7F1D1D] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI WARNING CENTER</span>
              </span>
              <span className="font-mono text-[10px]">{warnings.length} CẢNH BÁO</span>
            </div>
            <div className="border-x border-b border-[#C9C1B0] bg-[#FCF9F2]">
              <div className="max-h-56 overflow-y-auto divide-y divide-[#DFD8C8]">
                {warnings.length === 0 ? (
                  <div className="flex items-center gap-2 p-3 text-xs text-[#15803D]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Tất cả báo cáo EQM Daily đều đạt chuẩn đúng hạn.</span>
                  </div>
                ) : (
                  warnings.slice(0, 6).map((w) => (
                    <div
                      key={w.id}
                      onClick={() => onNavigate('EQM', { period: 'DAILY', vendorId: w.vendorId })}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#EFE9DC] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1A1A1A] truncate">
                          {w.vendorCode} · {w.reportName}
                        </p>
                        <p className="font-mono text-[10px] text-[#524D44]">{w.detail}</p>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold ${
                          w.severity === 'red' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {w.severity === 'red' ? 'TRỄ' : 'THIẾU'}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="border-t border-[#D6CFC0] bg-[#F6F2E9] px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => onNavigate('AI_ADVISOR')}
                  className="font-mono text-[11px] font-semibold text-[#0B1D39] hover:underline cursor-pointer"
                >
                  Mở AI Advisor phân tích sâu →
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

interface EqmHeaderAndTabsProps {
  activeModule: VaultModule;
  activePeriod: ReportPeriod;
  onSelectPeriod: (period: ReportPeriod) => void;
  totalVendors: number;
  submittedCells: number;
  lateCells: number;
  missingCells: number;
  onOpenAdmin: () => void;
}

export const EqmHeaderAndPeriodTabs: React.FC<EqmHeaderAndTabsProps> = ({
  activeModule,
  activePeriod,
  onSelectPeriod,
  totalVendors,
  submittedCells,
  lateCells,
  missingCells,
  onOpenAdmin,
}) => {
  const meta = MODULE_TITLES[activeModule];
  const tabs: {
    id: ReportPeriod;
    label: string;
    vi: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'HOURLY', label: 'HOURLY REPORT', vi: 'Theo giờ', icon: Clock },
    { id: 'DAILY', label: 'DAILY REPORT', vi: 'Theo ngày', icon: Calendar },
    { id: 'WEEKLY', label: 'WEEKLY REPORT', vi: 'Theo tuần', icon: CalendarRange },
    { id: 'MONTHLY', label: 'MONTHLY REPORT', vi: 'Theo tháng', icon: CalendarDays },
  ];

  return (
    <div className="border-t-2 border-b border-[#1A1A1A] bg-[#FCF9F2]">
      {/* Masthead Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#C9C1B0] px-5 py-3.5">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-[0.18em] text-[#524D44] uppercase">
            {meta.kicker}
          </p>
          <h1 className="mt-0.5 font-editorial text-2xl font-extrabold tracking-tight text-[#0B1D39] sm:text-3xl">
            {meta.title}
          </h1>
          <p className="mt-0.5 text-xs text-[#423E37]">{meta.subtitle}</p>
        </div>

        {/* Compact Editorial Tabular Metrics */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-4 border border-[#C9C1B0] bg-[#F6F2E9] px-3.5 py-2 font-mono tabular-nums">
            <div>
              <span className="block text-[10px] text-[#524D44]">ĐƠN VỊ</span>
              <strong className="text-sm text-[#0B1D39]">{totalVendors}</strong>
            </div>
            <span className="h-6 w-px bg-[#C9C1B0]" />
            <div>
              <span className="block text-[10px] text-[#15803D]">ĐÃ NỘP</span>
              <strong className="text-sm text-[#15803D]">{submittedCells}</strong>
            </div>
            <span className="h-6 w-px bg-[#C9C1B0]" />
            <div>
              <span className="block text-[10px] text-[#B45309]">CHƯA NỘP</span>
              <strong className="text-sm text-[#B45309]">{missingCells}</strong>
            </div>
            <span className="h-6 w-px bg-[#C9C1B0]" />
            <div>
              <span className="block text-[10px] text-[#B91C1C]">NỘP TRỄ</span>
              <strong className="text-sm text-[#B91C1C]">{lateCells}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 border border-[#0B1D39] bg-[#F6F2E9] px-3 py-2 text-xs font-semibold text-[#0B1D39] hover:bg-[#0B1D39] hover:text-[#FCF9F2] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quản trị danh mục</span>
          </button>
        </div>
      </div>

      {/* Compact Editorial Period Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#C9C1B0] bg-[#EFE9DC]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activePeriod === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectPeriod(tab.id)}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#0B1D39] text-[#FCF9F2]'
                  : 'text-[#2E2A24] hover:bg-[#E5DEC9]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`hidden md:inline font-normal text-[11px] ${
                  isActive ? 'text-[#D6CFC0]' : 'text-[#524D44]'
                }`}
              >
                ({tab.vi})
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface ControlTowerViewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  selectedDate: string;
  onNavigateModule: (mod: VaultModule) => void;
}

export const ControlTowerView: React.FC<ControlTowerViewProps> = ({
  vendors,
  reportTypes,
  submissions,
  selectedDate,
  onNavigateModule,
}) => {
  const activeVendors = vendors.filter((v) => v.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const dailyTypes = reportTypes.filter((rt) => rt.period === 'DAILY' && !rt.isHidden);
  const dailySubs = submissions.filter((s) => s.period === 'DAILY' && s.periodKey === selectedDate);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-b border-[#1A1A1A] bg-[#FCF9F2] px-5 py-4">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#524D44] uppercase">
            VDR 360° EXECUTIVE COMMAND
          </p>
          <h1 className="font-editorial text-2xl font-bold text-[#0B1D39]">
            CONTROL TOWER – TỔNG HỢP TUÂN THỦ 8 ĐƠN VỊ ({selectedDate})
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['EQM', 'PRODUCTION', 'QUALITY'] as VaultModule[]).map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => onNavigateModule(mod)}
              className="border border-[#0B1D39] bg-[#F6F2E9] px-3 py-1.5 font-mono text-xs font-semibold text-[#0B1D39] hover:bg-[#0B1D39] hover:text-[#FCF9F2] cursor-pointer"
            >
              MỞ {mod} →
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto border border-[#C9C1B0] bg-[#FCF9F2]">
        <table className="min-w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[#0B1D39] text-[#FCF9F2]">
              <th className="border-r border-white/15 px-4 py-2.5 font-editorial font-semibold">
                Đơn vị / Vendor
              </th>
              <th className="border-r border-white/15 px-4 py-2.5 text-center">EQM Daily</th>
              <th className="border-r border-white/15 px-4 py-2.5 text-center">Production Daily</th>
              <th className="border-r border-white/15 px-4 py-2.5 text-center">Quality Daily</th>
              <th className="px-4 py-2.5 text-right">Tổng hoàn thành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D6CFC0]">
            {activeVendors.map((v) => {
              const countFor = (mod: VaultModule) => {
                const modTypes = dailyTypes.filter((rt) => rt.module === mod);
                const subs = dailySubs.filter(
                  (s) => s.vendorId === v.id && s.module === mod && modTypes.some((rt) => rt.id === s.reportTypeId)
                );
                const late = subs.filter((s) => s.status === 'late').length;
                return { done: subs.length, total: modTypes.length, late };
              };
              const eqm = countFor('EQM');
              const prod = countFor('PRODUCTION');
              const qual = countFor('QUALITY');
              const totalDone = eqm.done + prod.done + qual.done;
              const totalExp = eqm.total + prod.total + qual.total;
              const pct = totalExp > 0 ? Math.round((totalDone / totalExp) * 100) : 0;

              return (
                <tr key={v.id} className="hover:bg-[#EFE9DC]/60">
                  <td className="border-r border-[#D6CFC0] px-4 py-2.5 font-semibold text-[#1A1A1A]">
                    {v.name}
                  </td>
                  <td className="border-r border-[#D6CFC0] px-4 py-2.5 text-center font-mono tabular-nums">
                    {eqm.done}/{eqm.total}
                    {eqm.late > 0 && <span className="ml-1 text-[#B91C1C]">({eqm.late} trễ)</span>}
                  </td>
                  <td className="border-r border-[#D6CFC0] px-4 py-2.5 text-center font-mono tabular-nums">
                    {prod.done}/{prod.total}
                  </td>
                  <td className="border-r border-[#D6CFC0] px-4 py-2.5 text-center font-mono tabular-nums">
                    {qual.done}/{qual.total}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                    <span
                      className={
                        pct === 100
                          ? 'text-[#15803D]'
                          : pct >= 50
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                      }
                    >
                      {totalDone}/{totalExp} ({pct}%)
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface DepartmentBriefViewProps {
  department: 'MANPOWER' | 'MATERIAL' | 'NEW_MODEL';
  selectedDate: string;
  onNavigate: (tab: VdrNavTab) => void;
}

export const DepartmentBriefView: React.FC<DepartmentBriefViewProps> = ({
  department,
  selectedDate,
  onNavigate,
}) => {
  const info = {
    MANPOWER: {
      title: 'MANPOWER – NHÂN LỰC & CA KÍP VENDOR',
      summary:
        'Phân hệ theo dõi quân số trực tiếp/gián tiếp và tỷ lệ chuyên cần theo từng Vendor trên nền tảng VDR 360°.',
      notes: [
        'Tập trung kiểm soát nhân lực vận hành máy CNC, SMT và kỹ thuật viên bảo trì EQM.',
        'Trong phiên bản hiện tại, toàn bộ báo cáo tài liệu chi tiết đang được vận hành đầy đủ tại phân hệ EQM – Equipment Management.',
      ],
    },
    MATERIAL: {
      title: 'MATERIAL – VẬT TƯ & LINH KIỆN THAY THẾ',
      summary:
        'Phân hệ theo dõi nguyên vật liệu đầu vào, tồn kho an toàn và phụ tùng bảo trì máy móc.',
      notes: [
        'Đối chiếu tiêu hao vật tư bảo trì hàng tháng giữa SEV Central và 7 Vendor.',
        'Bạn có thể nộp và lưu trữ báo cáo phụ tùng tháng trực tiếp tại tab MONTHLY REPORT trong EQM.',
      ],
    },
    NEW_MODEL: {
      title: 'NEW MODEL – TRIỂN KHAI MẪU MỚI',
      summary:
        'Phân hệ giám sát tiến độ chuẩn bị thiết bị, jig/fixture và chạy thử nghiệm mẫu mới.',
      notes: [
        'Ghi nhận các sự cố phát sinh và độ ổn định máy trong giai đoạn chạy thử PVT/MP.',
        'Chuyển sang EQM hoặc Report Center để xem tình trạng báo cáo thiết bị mới nhất.',
      ],
    },
  }[department];

  return (
    <div className="border-t-2 border-b border-[#1A1A1A] bg-[#FCF9F2] p-6 space-y-4">
      <div className="border-b border-[#C9C1B0] pb-3">
        <p className="font-mono text-[10px] font-semibold tracking-widest text-[#524D44] uppercase">
          VDR 360° DEPARTMENT EDITION · {selectedDate}
        </p>
        <h1 className="mt-1 font-editorial text-2xl font-bold text-[#0B1D39]">{info.title}</h1>
        <p className="mt-1 text-sm text-[#423E37]">{info.summary}</p>
      </div>
      <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#2E2A24]">
        {info.notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('EQM')}
          className="bg-[#0B1D39] px-4 py-2 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] cursor-pointer"
        >
          Chuyển đến EQM – Equipment Management →
        </button>
        <button
          type="button"
          onClick={() => onNavigate('VENDOR_DAILY')}
          className="border border-[#1A1A1A] bg-[#F6F2E9] px-4 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#EFE9DC] cursor-pointer"
        >
          Về trang nhất Report Center
        </button>
      </div>
    </div>
  );
};

interface AiAdvisorViewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  selectedDate: string;
  onNavigateEqm: () => void;
}

export const AiAdvisorView: React.FC<AiAdvisorViewProps> = ({
  vendors,
  reportTypes,
  submissions,
  selectedDate,
  onNavigateEqm,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<ExcelAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeVendors = vendors.filter((v) => v.isActive);
  const eqmDaily = reportTypes.filter(
    (rt) => rt.module === 'EQM' && rt.period === 'DAILY' && !rt.isHidden
  );
  const dailySubs = submissions.filter((s) => s.period === 'DAILY' && s.periodKey === selectedDate);

  const missingCount = useMemo(() => {
    let missing = 0;
    for (const rt of eqmDaily) {
      for (const v of activeVendors) {
        if (!dailySubs.some((s) => s.reportTypeId === rt.id && s.vendorId === v.id)) missing += 1;
      }
    }
    return missing;
  }, [eqmDaily, activeVendors, dailySubs]);

  const handleAnalyzeExcel = async (file: File) => {
    setSelectedFile(file);
    setIsAnalyzing(true);
    setError(null);
    setAnalysis(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buf, file.name, file.size);
      const payload = buildWorkbookApiPayload(parsed, 0);
      const res = await fetch('/api/excel/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbook: payload,
          slotContext: {
            title: 'VDR 360° AI Advisor — Kiểm tra báo cáo Vendor',
            description: 'Tóm tắt số liệu thiết bị, sản xuất hoặc chất lượng từ file Excel.',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Không thể phân tích file Excel.');
      setAnalysis(data.analysis as ExcelAnalysisResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi đọc file Excel.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-b border-[#1A1A1A] bg-[#FCF9F2] px-5 py-4">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#524D44] uppercase">
            VDR 360° INTELLIGENCE BRIEFING
          </p>
          <h1 className="font-editorial text-2xl font-bold text-[#0B1D39]">
            AI ADVISOR & CẢNH BÁO BÁO CÁO
          </h1>
          <p className="mt-0.5 text-xs text-[#423E37]">
            Tự động tổng hợp ô còn thiếu ({missingCount} ô EQM Daily ngày {selectedDate}) và đọc nhanh nội dung file Excel báo cáo.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateEqm}
          className="bg-[#0B1D39] px-4 py-2 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] cursor-pointer"
        >
          Mở bảng EQM →
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="border border-[#C9C1B0] bg-[#FCF9F2] p-5 lg:col-span-5 space-y-3">
          <div className="bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
            ĐỌC NHANH FILE EXCEL BẰNG AI
          </div>
          <label className="flex flex-col items-center justify-center border border-dashed border-[#8D8576] bg-[#F6F2E9] p-6 text-center hover:border-[#0B1D39] cursor-pointer">
            <FileSpreadsheet className="h-7 w-7 text-[#0B1D39]" aria-hidden="true" />
            <span className="mt-2 text-xs font-bold text-[#1A1A1A]">
              {selectedFile ? selectedFile.name : 'CHỌN FILE EXCEL (.XLSX / .XLS / .CSV) ĐỂ AI ĐỌC'}
            </span>
            <span className="mt-1 text-[11px] text-[#524D44]">
              AI sẽ tóm tắt số liệu và phát hiện điểm bất thường
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.ods"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleAnalyzeExcel(f);
              }}
              className="sr-only"
            />
          </label>
          {isAnalyzing && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#0B1D39]">
              <Sparkles className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>AI đang đọc và tổng hợp số liệu...</span>
            </div>
          )}
          {error && <p className="text-xs font-medium text-[#B91C1C]">{error}</p>}
        </div>

        <div className="border border-[#C9C1B0] bg-[#FCF9F2] p-5 lg:col-span-7">
          <div className="bg-[#0B1D39] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#FCF9F2] uppercase">
            KẾT QUẢ PHÂN TÍCH BIÊN TẬP
          </div>
          {analysis ? (
            <div className="mt-3 space-y-3 text-xs">
              <p className="font-editorial text-lg font-bold text-[#0B1D39]">
                {analysis.documentType}
              </p>
              <p className="leading-relaxed text-[#2E2A24]">{analysis.summary}</p>
              {analysis.keyInsights.length > 0 && (
                <div className="border-t border-[#D6CFC0] pt-3 space-y-1.5">
                  <p className="font-mono text-[10px] font-bold text-[#524D44] uppercase">
                    ĐIỂM NỔI BẬT CHÍNH
                  </p>
                  {analysis.keyInsights.map((ins, i) => (
                    <div key={i} className="border-b border-[#EFE9DC] pb-1.5">
                      <strong className="text-[#1A1A1A]">{ins.title}:</strong>{' '}
                      <span className="text-[#423E37]">{ins.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#524D44]">
              Hãy chọn một tệp Excel ở khung bên trái (hoặc mở chi tiết một ô đã nộp trong EQM) để AI tóm tắt nhanh nội dung báo cáo.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
