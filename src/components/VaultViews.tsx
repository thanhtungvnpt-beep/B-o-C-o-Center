import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Factory,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type {
  ReportPeriod,
  SidebarView,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultVendor,
} from '../types/vault';

const MODULE_META: Record<
  VaultModule,
  { title: string; subtitle: string; shortLabel: string; accent: string }
> = {
  PRODUCTION: {
    title: 'Production Reports',
    subtitle: 'Quản lý báo cáo sản xuất & sản lượng',
    shortLabel: 'Sản xuất',
    accent: '#2563EB',
  },
  EQM: {
    title: 'EQM Reports',
    subtitle: 'Quản lý các loại báo cáo thiết bị',
    shortLabel: 'EQM Thiết bị',
    accent: '#1D70F5',
  },
  QUALITY: {
    title: 'Quality Reports',
    subtitle: 'Quản lý báo cáo chất lượng IQC / OQC',
    shortLabel: 'Chất lượng',
    accent: '#0EA5E9',
  },
};

export const SidebarFactoryIllustration: React.FC = () => (
  <svg
    viewBox="0 0 220 150"
    className="w-full h-auto opacity-85 select-none pointer-events-none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="skyGlow" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0" />
        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.22" />
      </linearGradient>
      <linearGradient id="towerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#0F2752" stopOpacity="0.9" />
      </linearGradient>
    </defs>
    <rect width="220" height="150" fill="url(#skyGlow)" />
    {/* Distant factory silos & chimneys */}
    <rect x="18" y="68" width="12" height="62" rx="2" fill="url(#towerGrad)" />
    <rect x="34" y="42" width="10" height="88" rx="2" fill="url(#towerGrad)" />
    <rect x="52" y="54" width="24" height="76" rx="2" fill="#17386E" />
    <rect x="82" y="34" width="9" height="96" rx="2" fill="url(#towerGrad)" />
    <rect x="96" y="26" width="12" height="104" rx="2" fill="url(#towerGrad)" />
    <rect x="118" y="60" width="38" height="70" rx="2" fill="#153263" />
    <rect x="164" y="46" width="16" height="84" rx="2" fill="url(#towerGrad)" />
    <rect x="186" y="66" width="22" height="64" rx="2" fill="#183A70" />
    {/* Windows glow */}
    <rect x="58" y="66" width="4" height="4" fill="#93C5FD" opacity="0.7" />
    <rect x="66" y="66" width="4" height="4" fill="#93C5FD" opacity="0.5" />
    <rect x="126" y="72" width="6" height="5" fill="#FDE68A" opacity="0.65" />
    <rect x="138" y="72" width="6" height="5" fill="#93C5FD" opacity="0.65" />
    <rect x="126" y="84" width="6" height="5" fill="#93C5FD" opacity="0.55" />
    {/* Horizon line */}
    <rect x="0" y="130" width="220" height="20" fill="#081736" opacity="0.8" />
    <line x1="0" y1="130" x2="220" y2="130" stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="1" />
  </svg>
);

interface ModuleBannerAndTabsProps {
  activeModule: VaultModule;
  activePeriod: ReportPeriod;
  onSelectPeriod: (period: ReportPeriod) => void;
  totalVendors: number;
  submittedVendorsCount: number;
  missingVendorsCount: number;
}

export const ModuleBannerAndTabs: React.FC<ModuleBannerAndTabsProps> = ({
  activeModule,
  activePeriod,
  onSelectPeriod,
  totalVendors,
  submittedVendorsCount,
  missingVendorsCount,
}) => {
  const meta = MODULE_META[activeModule];

  const periodItems: {
    id: ReportPeriod;
    en: string;
    vi: string;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
    iconColor: string;
  }[] = [
    {
      id: 'HOURLY',
      en: 'Hourly',
      vi: 'Theo giờ',
      icon: Clock,
      iconBg: 'bg-sky-50 border-sky-200',
      iconColor: 'text-sky-600',
    },
    {
      id: 'DAILY',
      en: 'Daily',
      vi: 'Theo ngày',
      icon: Calendar,
      iconBg: 'bg-blue-50 border-blue-200',
      iconColor: 'text-blue-600',
    },
    {
      id: 'WEEKLY',
      en: 'Weekly',
      vi: 'Theo tuần',
      icon: CalendarRange,
      iconBg: 'bg-indigo-50 border-indigo-200',
      iconColor: 'text-indigo-600',
    },
    {
      id: 'MONTHLY',
      en: 'Monthly',
      vi: 'Theo tháng',
      icon: CalendarDays,
      iconBg: 'bg-emerald-50 border-emerald-200',
      iconColor: 'text-emerald-600',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_540px]">
      {/* Left Hero Banner matching reference screenshot */}
      <div className="relative overflow-hidden rounded-xl border border-[#C9DCF5] bg-gradient-to-r from-[#DCEBFE] via-[#EAF3FF] to-[#F4F8FF] px-5 py-4 shadow-xs">
        {/* Crisp decorative industrial robot arm & skyline SVG on left */}
        <svg
          viewBox="0 0 260 110"
          className="pointer-events-none absolute -left-2 bottom-0 h-full w-[220px] opacity-35 sm:opacity-50"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bannerArm" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <path
            d="M14 106 L14 78 L34 78 L34 62 L58 62 L58 106 Z"
            fill="#93C5FD"
            fillOpacity="0.35"
          />
          <path
            d="M42 96 L72 44 L126 26 L152 46"
            fill="none"
            stroke="#2563EB"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.28"
          />
          <circle cx="72" cy="44" r="10" fill="url(#bannerArm)" stroke="#1D4ED8" strokeOpacity="0.35" />
          <circle cx="126" cy="26" r="8" fill="url(#bannerArm)" stroke="#1D4ED8" strokeOpacity="0.35" />
          <circle cx="42" cy="96" r="14" fill="#3B82F6" fillOpacity="0.22" />
        </svg>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 sm:pl-24">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A2558]">
              {meta.title}
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[#2A4A7F]">{meta.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="rounded-lg border border-blue-200/80 bg-white/85 px-3 py-1.5 backdrop-blur-xs">
              <span className="text-slate-500">Tổng Vendor:</span>{' '}
              <strong className="font-mono text-sm tabular-nums text-slate-900">
                {totalVendors}
              </strong>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-1.5">
              <span className="text-emerald-700">Đã nộp đủ:</span>{' '}
              <strong className="font-mono text-sm tabular-nums text-emerald-800">
                {submittedVendorsCount}
              </strong>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5">
              <span className="text-amber-700">Còn thiếu:</span>{' '}
              <strong className="font-mono text-sm tabular-nums text-amber-800">
                {missingVendorsCount}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Right 4 Reporting Period Cards */}
      <div className="grid grid-cols-4 gap-2.5">
        {periodItems.map((item) => {
          const Icon = item.icon;
          const active = activePeriod === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPeriod(item.id)}
              className={`group relative flex flex-col items-center justify-center rounded-xl px-2 py-2.5 text-center transition-all cursor-pointer ${
                active
                  ? 'border-2 border-[#1D70F5] bg-white shadow-sm'
                  : 'border border-[#D4E2F4] bg-white/85 hover:border-blue-300 hover:bg-white'
              }`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg border ${item.iconBg} ${item.iconColor}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span
                className={`mt-1.5 font-display text-[13px] font-bold leading-tight ${
                  active ? 'text-[#0A2558]' : 'text-slate-800'
                }`}
              >
                {item.en}
              </span>
              <span
                className={`text-[11px] font-medium ${
                  active ? 'text-[#1D70F5]' : 'text-slate-500'
                }`}
              >
                {item.vi}
              </span>
              {active && (
                <span className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#1D70F5]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface HomeOverviewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  selectedDate: string;
  onNavigateView: (view: SidebarView, period?: ReportPeriod) => void;
}

export const HomeOverview: React.FC<HomeOverviewProps> = ({
  vendors,
  reportTypes,
  submissions,
  selectedDate,
  onNavigateView,
}) => {
  const activeVendors = vendors.filter((v) => v.isActive);
  const modules: { id: VaultModule; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'EQM', icon: Settings },
    { id: 'PRODUCTION', icon: Factory },
    { id: 'QUALITY', icon: ShieldCheck },
  ];

  const moduleCards = useMemo(() => {
    return modules.map((m) => {
      const dailyTypes = reportTypes.filter(
        (rt) => rt.module === m.id && rt.period === 'DAILY' && !rt.isHidden
      );
      const expected = dailyTypes.length * activeVendors.length;
      const matched = submissions.filter(
        (s) =>
          s.module === m.id &&
          s.period === 'DAILY' &&
          s.periodKey === selectedDate &&
          dailyTypes.some((rt) => rt.id === s.reportTypeId)
      );
      const late = matched.filter((s) => s.status === 'late').length;
      const pct = expected > 0 ? Math.round((matched.length / expected) * 100) : 0;
      return {
        ...m,
        meta: MODULE_META[m.id],
        typeCount: dailyTypes.length,
        expected,
        submitted: matched.length,
        late,
        missing: Math.max(0, expected - matched.length),
        pct,
      };
    });
  }, [activeVendors.length, reportTypes, submissions, selectedDate]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4E2F4] bg-white p-5 shadow-xs">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0A2558]">
            Tổng quan VENDOR DAILY – PRODUCTION REPORT VAULT
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Theo dõi nhanh tiến độ nộp báo cáo của SEV và {Math.max(0, activeVendors.length - 1)} Vendor trong ngày{' '}
            <span className="font-mono font-semibold text-slate-800">{selectedDate}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateView('EQM', 'DAILY')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D70F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          <span>Mở bảng EQM Daily</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {moduleCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="flex flex-col justify-between rounded-xl border border-[#D4E2F4] bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#1D70F5]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {card.meta.shortLabel}
                      </h2>
                      <p className="text-[11px] text-slate-500">{card.typeCount} loại báo cáo ngày</p>
                    </div>
                  </div>
                  <span className="font-mono text-lg font-bold tabular-nums text-[#1D70F5]">
                    {card.pct}%
                  </span>
                </div>

                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#1D70F5] transition-all"
                    style={{ width: `${card.pct}%` }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-50 py-2">
                    <p className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                      {card.submitted}
                    </p>
                    <p className="text-[11px] text-emerald-800">Đã nộp</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 py-2">
                    <p className="font-mono text-sm font-bold tabular-nums text-amber-700">
                      {card.missing}
                    </p>
                    <p className="text-[11px] text-amber-800">Còn thiếu</p>
                  </div>
                  <div className="rounded-lg bg-red-50 py-2">
                    <p className="font-mono text-sm font-bold tabular-nums text-red-700">
                      {card.late}
                    </p>
                    <p className="text-[11px] text-red-800">Nộp trễ</p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateView(card.id, 'DAILY')}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100/70 cursor-pointer"
              >
                <span>Vào phân hệ {card.meta.shortLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface DailyOverviewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  selectedDate: string;
  onNavigateView: (view: SidebarView, period?: ReportPeriod) => void;
}

export const DailyOverview: React.FC<DailyOverviewProps> = ({
  vendors,
  reportTypes,
  submissions,
  selectedDate,
  onNavigateView,
}) => {
  const activeVendors = vendors.filter((v) => v.isActive);
  const dailyTypes = reportTypes.filter((rt) => rt.period === 'DAILY' && !rt.isHidden);
  const dailySubs = submissions.filter((s) => s.period === 'DAILY' && s.periodKey === selectedDate);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4E2F4] bg-white p-5 shadow-xs">
        <div>
          <h1 className="font-display text-lg font-bold text-[#0A2558]">
            Tổng hợp Báo cáo hàng ngày ({selectedDate})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Đối soát nhanh tình trạng nộp báo cáo ngày của 8 đơn vị trên cả 3 phân hệ Production, EQM và Quality.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['EQM', 'PRODUCTION', 'QUALITY'] as VaultModule[]).map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => onNavigateView(mod, 'DAILY')}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              {MODULE_META[mod].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#D4E2F4] bg-white shadow-xs">
        <table className="min-w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[#0A1F44] text-white">
              <th className="px-4 py-3 font-display font-semibold">Đơn vị</th>
              <th className="px-4 py-3 text-center">EQM</th>
              <th className="px-4 py-3 text-center">Sản xuất</th>
              <th className="px-4 py-3 text-center">Chất lượng</th>
              <th className="px-4 py-3 text-right">Tổng hoàn thành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activeVendors.map((v) => {
              const countFor = (mod: VaultModule) => {
                const modTypes = dailyTypes.filter((rt) => rt.module === mod);
                const done = dailySubs.filter(
                  (s) => s.vendorId === v.id && s.module === mod && modTypes.some((rt) => rt.id === s.reportTypeId)
                ).length;
                return { done, total: modTypes.length };
              };
              const eqm = countFor('EQM');
              const prod = countFor('PRODUCTION');
              const qual = countFor('QUALITY');
              const totalDone = eqm.done + prod.done + qual.done;
              const totalExp = eqm.total + prod.total + qual.total;
              const pct = totalExp > 0 ? Math.round((totalDone / totalExp) * 100) : 0;

              return (
                <tr key={v.id} className="hover:bg-blue-50/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: v.badgeColor }}
                        className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                      >
                        {v.code}
                      </span>
                      <span className="font-medium text-slate-900">{v.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center font-mono tabular-nums">
                    {eqm.done}/{eqm.total}
                  </td>
                  <td className="px-4 py-3 text-center font-mono tabular-nums">
                    {prod.done}/{prod.total}
                  </td>
                  <td className="px-4 py-3 text-center font-mono tabular-nums">
                    {qual.done}/{qual.total}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                    <span className={pct === 100 ? 'text-emerald-700' : 'text-blue-700'}>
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

interface StatsViewProps {
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  submissions: VaultSubmission[];
  periodKeyMap: Record<ReportPeriod, string>;
}

export const StatsView: React.FC<StatsViewProps> = ({
  vendors,
  reportTypes,
  submissions,
  periodKeyMap,
}) => {
  const [moduleFilter, setModuleFilter] = useState<'ALL' | VaultModule>('ALL');
  const [periodFilter, setPeriodFilter] = useState<ReportPeriod>('DAILY');

  const activeVendors = vendors.filter((v) => v.isActive);
  const targetPeriodKey = periodKeyMap[periodFilter];

  const rows = useMemo(() => {
    const activeTypes = reportTypes.filter(
      (rt) =>
        !rt.isHidden &&
        rt.period === periodFilter &&
        (moduleFilter === 'ALL' || rt.module === moduleFilter)
    );
    const activeTypeIds = new Set(activeTypes.map((t) => t.id));

    return activeVendors.map((v) => {
      const vendorSubs = submissions.filter(
        (s) =>
          s.vendorId === v.id &&
          s.period === periodFilter &&
          s.periodKey === targetPeriodKey &&
          activeTypeIds.has(s.reportTypeId)
      );
      const onTime = vendorSubs.filter((s) => s.status === 'submitted').length;
      const late = vendorSubs.filter((s) => s.status === 'late').length;
      const totalExpected = activeTypes.length;
      const missing = Math.max(0, totalExpected - vendorSubs.length);
      const rate = totalExpected > 0 ? Math.round((vendorSubs.length / totalExpected) * 100) : 0;

      return { vendor: v, totalExpected, onTime, late, missing, rate };
    });
  }, [activeVendors, reportTypes, submissions, moduleFilter, periodFilter, targetPeriodKey]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4E2F4] bg-white p-5 shadow-xs">
        <div>
          <h1 className="font-display text-lg font-bold text-[#0A2558]">
            Thống kê tuân thủ nộp báo cáo theo Vendor
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Kỳ đối soát: <span className="font-mono font-semibold text-slate-800">{targetPeriodKey}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as 'ALL' | VaultModule)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">Tất cả phân hệ</option>
            <option value="EQM">EQM (Thiết bị)</option>
            <option value="PRODUCTION">PRODUCTION (Sản xuất)</option>
            <option value="QUALITY">QUALITY (Chất lượng)</option>
          </select>
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as ReportPeriod)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="HOURLY">Hourly (Theo giờ)</option>
            <option value="DAILY">Daily (Theo ngày)</option>
            <option value="WEEKLY">Weekly (Theo tuần)</option>
            <option value="MONTHLY">Monthly (Theo tháng)</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#D4E2F4] bg-white shadow-xs">
        <table className="min-w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[#0A1F44] text-white">
              <th className="px-4 py-3 font-display font-semibold">Đơn vị / Vendor</th>
              <th className="px-4 py-3 text-right">Phải nộp</th>
              <th className="px-4 py-3 text-right">Đúng hạn</th>
              <th className="px-4 py-3 text-right">Nộp trễ</th>
              <th className="px-4 py-3 text-right">Còn thiếu</th>
              <th className="px-4 py-3 text-right">Tỷ lệ hoàn thành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.vendor.id} className="hover:bg-blue-50/30">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      style={{ backgroundColor: r.vendor.badgeColor }}
                      className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                    >
                      {r.vendor.code}
                    </span>
                    <span className="font-semibold text-slate-900">{r.vendor.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                  {r.totalExpected}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                  {r.onTime}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700 font-semibold">
                  {r.late}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                  {r.missing}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                    {r.rate === 100 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : r.missing > 0 ? (
                      <AlertCircle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    ) : null}
                    {r.rate}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
