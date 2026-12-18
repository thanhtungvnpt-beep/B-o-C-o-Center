import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Database,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AdminSettingsView } from './components/AdminSettingsView';
import { ReportDetailModal } from './components/ReportDetailModal';
import { ReportingMatrix } from './components/ReportingMatrix';
import {
  AiAdvisorView,
  ControlTowerView,
  DepartmentBriefView,
  EqmHeaderAndPeriodTabs,
  VendorDailyFrontPage,
} from './components/VaultViews';
import {
  buildDemoSubmissions,
  DEFAULT_REPORT_TYPES_SEED,
  DEFAULT_USER_PERMISSIONS_SEED,
  DEFAULT_VENDORS_SEED,
} from './data/vaultSeed';
import { auth, googleProvider } from './firebase';
import {
  createReportTypeInFirestore,
  deletePermissionInFirestore,
  deleteReportTypeInFirestore,
  evaluateSubmissionStatus,
  listSubmissionVersions,
  listVaultReportTypes,
  listVaultSubmissions,
  listVaultUserPermissions,
  listVaultVendors,
  savePermissionInFirestore,
  saveSubmissionToFirestore,
  saveVendorInFirestore,
  seedInitialVaultInFirestore,
  updateReportTypeInFirestore,
  uploadFileWithProgress,
} from './services/vaultStore';
import type {
  ReportPeriod,
  UserRole,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultSubmissionVersion,
  VaultUserPermission,
  VaultVendor,
  VdrNavTab,
} from './types/vault';

const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.xlsx',
  '.xls',
  '.csv',
  '.ods',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
];

const DEFAULT_DEMO_DATE = '2026-12-18';

function createLocalVendors(): VaultVendor[] {
  const now = new Date().toISOString();
  return DEFAULT_VENDORS_SEED.map((v) => ({
    ...v,
    ownerId: 'demo',
    createdAt: now,
    updatedAt: now,
    isCloudSynced: false,
  }));
}

function createLocalReportTypes(): VaultReportType[] {
  const now = new Date().toISOString();
  return DEFAULT_REPORT_TYPES_SEED.map((rt) => ({
    ...rt,
    ownerId: 'demo',
    createdAt: now,
    updatedAt: now,
    isCloudSynced: false,
  }));
}

function createLocalPermissions(): VaultUserPermission[] {
  const now = new Date().toISOString();
  return DEFAULT_USER_PERMISSIONS_SEED.map((p) => ({
    ...p,
    ownerId: 'demo',
    createdAt: now,
    updatedAt: now,
    isCloudSynced: false,
  }));
}

function formatViDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function getIsoWeekFromDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '2026-W51';
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNum = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  return `${target.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

const VDR_NAV_ITEMS: { id: VdrNavTab; label: string }[] = [
  { id: 'HOME', label: 'Home' },
  { id: 'VENDOR_DAILY', label: 'Report Center' },
  { id: 'CONTROL_TOWER', label: 'Control Tower' },
  { id: 'PRODUCTION', label: 'Production' },
  { id: 'EQM', label: 'EQM' },
  { id: 'QUALITY', label: 'Quality' },
  { id: 'MANPOWER', label: 'Manpower' },
  { id: 'MATERIAL', label: 'Material' },
  { id: 'NEW_MODEL', label: 'New Model' },
  { id: 'REPORTS', label: 'Reports' },
  { id: 'AI_ADVISOR', label: 'AI Advisor' },
];

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Navigation & Period state
  const [activeTab, setActiveTab] = useState<VdrNavTab>('VENDOR_DAILY');
  const [activePeriod, setActivePeriod] = useState<ReportPeriod>('DAILY');
  const [selectedDate, setSelectedDate] = useState<string>(DEFAULT_DEMO_DATE);
  const [selectedHour, setSelectedHour] = useState<string>('10');
  const [selectedWeek, setSelectedWeek] = useState<string>(() => getIsoWeekFromDate(DEFAULT_DEMO_DATE));
  const [selectedMonth, setSelectedMonth] = useState<string>(DEFAULT_DEMO_DATE.slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilterId, setVendorFilterId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'missing' | 'late'>('all');

  // Core Vault Data
  const [vendors, setVendors] = useState<VaultVendor[]>(() => createLocalVendors());
  const [reportTypes, setReportTypes] = useState<VaultReportType[]>(() => createLocalReportTypes());
  const [submissions, setSubmissions] = useState<VaultSubmission[]>(
    () => buildDemoSubmissions(DEFAULT_DEMO_DATE).submissions
  );
  const [demoVersions, setDemoVersions] = useState<Record<string, VaultSubmissionVersion[]>>(
    () => buildDemoSubmissions(DEFAULT_DEMO_DATE).versions
  );
  const [permissions, setPermissions] = useState<VaultUserPermission[]>(() => createLocalPermissions());

  // Cloud state
  const [isCloudMode, setIsCloudMode] = useState(false);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [needsCloudSeed, setNeedsCloudSeed] = useState(false);
  const [isSeedingCloud, setIsSeedingCloud] = useState(false);

  // Role Preview / Access Control
  const [currentRole, setCurrentRole] = useState<UserRole>('ADMIN');
  const [currentAssignedVendorId, setCurrentAssignedVendorId] = useState('');

  // Upload & Error feedback
  const [uploadProgressMap, setUploadProgressMap] = useState<Record<string, number>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Header popover & refs
  const [showUserMenu, setShowUserMenu] = useState(false);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  // Detail Modal state
  const [detailTarget, setDetailTarget] = useState<{
    submissionId: string;
    reportTypeId: string;
    vendorId: string;
  } | null>(null);
  const [modalVersions, setModalVersions] = useState<VaultSubmissionVersion[]>([]);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  const periodKeyMap: Record<ReportPeriod, string> = useMemo(
    () => ({
      HOURLY: `${selectedDate}T${selectedHour}`,
      DAILY: selectedDate,
      WEEKLY: selectedWeek,
      MONTHLY: selectedMonth,
    }),
    [selectedDate, selectedHour, selectedWeek, selectedMonth]
  );

  const activePeriodKey = periodKeyMap[activePeriod];

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setSelectedDate(nextDate);
    setSelectedWeek(getIsoWeekFromDate(nextDate));
    setSelectedMonth(nextDate.slice(0, 7));
  };

  // Load Firestore data when authenticated
  const loadCloudData = useCallback(async (uid: string) => {
    setIsLoadingCloud(true);
    setBannerError(null);
    try {
      const [vList, rtList, subList, permList] = await Promise.all([
        listVaultVendors(uid),
        listVaultReportTypes(uid),
        listVaultSubmissions(uid),
        listVaultUserPermissions(uid),
      ]);

      if (vList.length === 0 && rtList.length === 0) {
        setNeedsCloudSeed(true);
        setVendors([]);
        setReportTypes([]);
        setSubmissions([]);
        setPermissions(permList);
      } else {
        setNeedsCloudSeed(false);
        setVendors(vList);
        setReportTypes(rtList);
        setSubmissions(subList);
        setPermissions(permList);
      }
      setIsCloudMode(true);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể tải dữ liệu từ máy chủ.');
    } finally {
      setIsLoadingCloud(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadCloudData(nextUser.uid);
      } else {
        const demo = buildDemoSubmissions(DEFAULT_DEMO_DATE);
        setIsCloudMode(false);
        setNeedsCloudSeed(false);
        setVendors(createLocalVendors());
        setReportTypes(createLocalReportTypes());
        setSubmissions(demo.submissions);
        setDemoVersions(demo.versions);
        setPermissions(createLocalPermissions());
      }
    });
    return () => unsub();
  }, [loadCloudData]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setShowUserMenu(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng nhập Google không thành công.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setShowUserMenu(false);
    setDetailTarget(null);
  };

  const handleSeedCloudVault = async () => {
    if (!user) return;
    setIsSeedingCloud(true);
    setBannerError(null);
    try {
      const seeded = await seedInitialVaultInFirestore(user.uid);
      setVendors(seeded.vendors);
      setReportTypes(seeded.reportTypes);
      setPermissions(seeded.permissions);
      setSubmissions([]);
      setNeedsCloudSeed(false);
      setBannerNotice('Đã khởi tạo 8 đơn vị và danh mục báo cáo mẫu trên tài khoản của bạn.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể khởi tạo dữ liệu mẫu.');
    } finally {
      setIsSeedingCloud(false);
    }
  };

  const activeModule: VaultModule =
    activeTab === 'PRODUCTION' || activeTab === 'QUALITY' ? activeTab : 'EQM';

  const activeVendors = useMemo(
    () =>
      vendors
        .filter((v) => v.isActive)
        .filter((v) => !vendorFilterId || v.id === vendorFilterId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [vendors, vendorFilterId]
  );

  const matrixReportTypes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reportTypes
      .filter((rt) => rt.module === activeModule && rt.period === activePeriod && !rt.isHidden)
      .filter((rt) => {
        if (!q) return true;
        if (rt.name.toLowerCase().includes(q) || rt.subLabel.toLowerCase().includes(q)) return true;
        return submissions.some(
          (s) =>
            s.reportTypeId === rt.id &&
            s.periodKey === activePeriodKey &&
            s.fileName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [reportTypes, activeModule, activePeriod, searchQuery, submissions, activePeriodKey]);

  const filteredMatrixSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (s.module !== activeModule || s.period !== activePeriod || s.periodKey !== activePeriodKey) {
        return false;
      }
      if (statusFilter === 'submitted' && s.status !== 'submitted') return false;
      if (statusFilter === 'late' && s.status !== 'late') return false;
      if (statusFilter === 'missing') return false;
      if (q && !s.fileName.toLowerCase().includes(q)) {
        const rt = reportTypes.find((r) => r.id === s.reportTypeId);
        if (!rt || (!rt.name.toLowerCase().includes(q) && !rt.subLabel.toLowerCase().includes(q))) {
          return false;
        }
      }
      return true;
    });
  }, [submissions, activeModule, activePeriod, activePeriodKey, statusFilter, searchQuery, reportTypes]);

  // Matrix header summary counters
  const matrixCounters = useMemo(() => {
    const allActiveVendors = vendors.filter((v) => v.isActive);
    const activeTypes = reportTypes.filter(
      (rt) => rt.module === activeModule && rt.period === activePeriod && !rt.isHidden
    );
    const totalExpected = allActiveVendors.length * activeTypes.length;
    const periodSubs = submissions.filter(
      (s) =>
        s.module === activeModule &&
        s.period === activePeriod &&
        s.periodKey === activePeriodKey &&
        activeTypes.some((rt) => rt.id === s.reportTypeId)
    );
    const late = periodSubs.filter((s) => s.status === 'late').length;
    return {
      totalVendors: allActiveVendors.length,
      submitted: periodSubs.length,
      late,
      missing: Math.max(0, totalExpected - periodSubs.length),
    };
  }, [vendors, reportTypes, submissions, activeModule, activePeriod, activePeriodKey]);

  const handleUploadToCell = async (
    reportType: VaultReportType,
    vendor: VaultVendor,
    file: File,
    note?: string
  ) => {
    setBannerError(null);
    setBannerNotice(null);

    if (
      currentRole === 'VENDOR_UPLOADER' &&
      currentAssignedVendorId &&
      currentAssignedVendorId !== vendor.id
    ) {
      setBannerError(
        'Tài khoản hiện tại chỉ được phép nộp báo cáo cho đơn vị được phân quyền.'
      );
      return;
    }

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setBannerError(
        `Định dạng tệp "${file.name}" không được hỗ trợ. Hỗ trợ PDF, Excel, Word và hình ảnh.`
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setBannerError('Dung lượng tệp vượt quá 25MB.');
      return;
    }

    const cellKey = `${reportType.id}__${vendor.id}`;
    setUploadProgressMap((prev) => ({ ...prev, [cellKey]: 5 }));

    try {
      const uploaded = await uploadFileWithProgress(file, (pct) => {
        setUploadProgressMap((prev) => ({ ...prev, [cellKey]: pct }));
      });

      const existing =
        submissions.find(
          (s) =>
            s.module === reportType.module &&
            s.period === reportType.period &&
            s.periodKey === activePeriodKey &&
            s.reportTypeId === reportType.id &&
            s.vendorId === vendor.id
        ) ?? null;

      const status = evaluateSubmissionStatus(selectedDate, reportType.deadlineTime);
      const isDuplicate = Boolean(existing);
      const uploaderName =
        user?.displayName ||
        user?.email?.split('@')[0] ||
        (currentRole === 'VENDOR_UPLOADER' ? `Nhân viên ${vendor.code}` : 'Tùn Ngo');

      if (user && isCloudMode) {
        const saved = await saveSubmissionToFirestore({
          uid: user.uid,
          existingSubmission: existing,
          module: reportType.module,
          period: reportType.period,
          periodKey: activePeriodKey,
          reportDate: selectedDate,
          reportTypeId: reportType.id,
          vendorId: vendor.id,
          status,
          isDuplicate,
          fileInfo: uploaded,
          uploadedBy: uploaderName,
          note,
        });

        setSubmissions((prev) => {
          const without = prev.filter((s) => s.id !== saved.submission.id);
          return [saved.submission, ...without];
        });
        if (detailTarget?.submissionId === saved.submission.id) {
          setModalVersions((prev) => [saved.newVersion, ...prev]);
        }
      } else {
        const nowIso = new Date().toISOString();
        const subId = existing?.id ?? `local_sub_${Date.now()}`;
        const nextVerNum = existing ? existing.versionCount + 1 : 1;
        const nextSub: VaultSubmission = {
          id: subId,
          ownerId: 'demo',
          module: reportType.module,
          period: reportType.period,
          periodKey: activePeriodKey,
          reportDate: selectedDate,
          reportTypeId: reportType.id,
          vendorId: vendor.id,
          status,
          isDuplicate,
          fileName: uploaded.fileName,
          fileSize: uploaded.fileSize,
          mimeType: uploaded.mimeType,
          fileUrl: uploaded.fileUrl,
          uploadedBy: uploaderName,
          uploadedAt: nowIso,
          versionCount: nextVerNum,
          note: note?.trim() || existing?.note,
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
          isCloudSynced: false,
          isDemoData: true,
        };
        const newVer: VaultSubmissionVersion = {
          id: `${subId}_v${nextVerNum}`,
          ownerId: 'demo',
          submissionId: subId,
          versionNumber: nextVerNum,
          fileName: uploaded.fileName,
          fileSize: uploaded.fileSize,
          mimeType: uploaded.mimeType,
          fileUrl: uploaded.fileUrl,
          uploadedBy: uploaderName,
          status,
          note: note?.trim() || undefined,
          createdAt: nowIso,
        };

        setSubmissions((prev) => [nextSub, ...prev.filter((s) => s.id !== subId)]);
        setDemoVersions((prev) => ({
          ...prev,
          [subId]: [newVer, ...(prev[subId] ?? [])],
        }));
        if (detailTarget?.submissionId === subId) {
          setModalVersions((prev) => [newVer, ...prev]);
        }
      }

      setBannerNotice(
        isDuplicate
          ? `Đã cập nhật phiên bản mới cho ${vendor.code} – ${reportType.name} (lịch sử cũ được giữ nguyên).`
          : `Đã ghi nhận báo cáo ${vendor.code} – ${reportType.name}${status === 'late' ? ' (nộp trễ)' : ''}.`
      );
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Tải lên thất bại.');
    } finally {
      setUploadProgressMap((prev) => {
        const copy = { ...prev };
        delete copy[cellKey];
        return copy;
      });
    }
  };

  const handleOpenSubmissionDetail = async (
    submission: VaultSubmission,
    reportType: VaultReportType,
    vendor: VaultVendor
  ) => {
    setDetailTarget({
      submissionId: submission.id,
      reportTypeId: reportType.id,
      vendorId: vendor.id,
    });

    if (user && submission.isCloudSynced) {
      setIsLoadingVersions(true);
      try {
        const list = await listSubmissionVersions(user.uid, submission.id);
        setModalVersions(list);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Không thể tải lịch sử phiên bản.');
        setModalVersions([]);
      } finally {
        setIsLoadingVersions(false);
      }
    } else {
      setModalVersions(demoVersions[submission.id] ?? []);
    }
  };

  // Admin handlers
  const handleSaveReportType = async (
    editingId: string | null,
    input: Omit<VaultReportType, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
  ) => {
    if (user && isCloudMode) {
      if (editingId) {
        await updateReportTypeInFirestore(editingId, input);
        setReportTypes((prev) =>
          prev.map((rt) =>
            rt.id === editingId ? { ...rt, ...input, updatedAt: new Date().toISOString() } : rt
          )
        );
      } else {
        const created = await createReportTypeInFirestore(user.uid, input);
        setReportTypes((prev) => [...prev, created]);
      }
    } else {
      const nowIso = new Date().toISOString();
      if (editingId) {
        setReportTypes((prev) =>
          prev.map((rt) => (rt.id === editingId ? { ...rt, ...input, updatedAt: nowIso } : rt))
        );
      } else {
        setReportTypes((prev) => [
          ...prev,
          {
            ...input,
            id: `local_rt_${Date.now()}`,
            ownerId: 'demo',
            createdAt: nowIso,
            updatedAt: nowIso,
            isCloudSynced: false,
          },
        ]);
      }
    }
  };

  const handleToggleHideReportType = async (rt: VaultReportType) => {
    const nextInput = {
      module: rt.module,
      period: rt.period,
      name: rt.name,
      subLabel: rt.subLabel,
      description: rt.description,
      iconKey: rt.iconKey,
      deadlineTime: rt.deadlineTime,
      windowStart: rt.windowStart,
      windowEnd: rt.windowEnd,
      isHidden: !rt.isHidden,
      sortOrder: rt.sortOrder,
    };
    if (user && rt.isCloudSynced) {
      await updateReportTypeInFirestore(rt.id, nextInput);
    }
    setReportTypes((prev) =>
      prev.map((item) => (item.id === rt.id ? { ...item, isHidden: !rt.isHidden } : item))
    );
  };

  const handleReorderReportType = async (rt: VaultReportType, direction: 'up' | 'down') => {
    const group = reportTypes
      .filter((item) => item.module === rt.module && item.period === rt.period)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = group.findIndex((item) => item.id === rt.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= group.length) return;

    const target = group[swapIdx];
    const orderA = rt.sortOrder;
    const orderB =
      target.sortOrder === orderA
        ? direction === 'up'
          ? orderA - 1
          : orderA + 1
        : target.sortOrder;

    if (user && rt.isCloudSynced && target.isCloudSynced) {
      await Promise.all([
        updateReportTypeInFirestore(rt.id, { ...rt, sortOrder: orderB }),
        updateReportTypeInFirestore(target.id, { ...target, sortOrder: orderA }),
      ]);
    }
    setReportTypes((prev) =>
      prev.map((item) => {
        if (item.id === rt.id) return { ...item, sortOrder: orderB };
        if (item.id === target.id) return { ...item, sortOrder: orderA };
        return item;
      })
    );
  };

  const handleDeleteReportType = async (rt: VaultReportType) => {
    if (user && rt.isCloudSynced) {
      await deleteReportTypeInFirestore(rt.id);
    }
    setReportTypes((prev) => prev.filter((item) => item.id !== rt.id));
  };

  const handleSaveVendor = async (
    editing: VaultVendor | null,
    input: {
      code: string;
      name: string;
      badgeColor: string;
      isCentral: boolean;
      isActive: boolean;
      sortOrder: number;
    }
  ) => {
    if (user && isCloudMode) {
      const saved = await saveVendorInFirestore(user.uid, editing, input);
      setVendors((prev) => {
        const exists = prev.some((v) => v.id === saved.id);
        return exists ? prev.map((v) => (v.id === saved.id ? saved : v)) : [...prev, saved];
      });
    } else {
      const nowIso = new Date().toISOString();
      if (editing) {
        setVendors((prev) =>
          prev.map((v) => (v.id === editing.id ? { ...v, ...input, updatedAt: nowIso } : v))
        );
      } else {
        setVendors((prev) => [
          ...prev,
          {
            ...input,
            id: `local_v_${Date.now()}`,
            ownerId: 'demo',
            createdAt: nowIso,
            updatedAt: nowIso,
            isCloudSynced: false,
          },
        ]);
      }
    }
  };

  const handleSavePermission = async (
    input: Omit<VaultUserPermission, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
  ) => {
    if (user && isCloudMode) {
      const saved = await savePermissionInFirestore(user.uid, input);
      setPermissions((prev) => [...prev, saved]);
    } else {
      const nowIso = new Date().toISOString();
      setPermissions((prev) => [
        ...prev,
        {
          ...input,
          id: `local_perm_${Date.now()}`,
          ownerId: 'demo',
          createdAt: nowIso,
          updatedAt: nowIso,
          isCloudSynced: false,
        },
      ]);
    }
  };

  const handleDeletePermission = async (perm: VaultUserPermission) => {
    if (user && perm.isCloudSynced) {
      await deletePermissionInFirestore(perm.id);
    }
    setPermissions((prev) => prev.filter((p) => p.id !== perm.id));
  };

  const modalSubmission = detailTarget
    ? submissions.find((s) => s.id === detailTarget.submissionId) ?? null
    : null;
  const modalReportType = detailTarget
    ? reportTypes.find((r) => r.id === detailTarget.reportTypeId) ?? null
    : null;
  const modalVendor = detailTarget
    ? vendors.find((v) => v.id === detailTarget.vendorId) ?? null
    : null;

  const userDisplayName = user?.displayName || user?.email?.split('@')[0] || 'Tùn Ngo';
  const isVendorDailyFamilyActive =
    activeTab === 'VENDOR_DAILY' ||
    activeTab === 'EQM' ||
    activeTab === 'PRODUCTION' ||
    activeTab === 'QUALITY' ||
    activeTab === 'REPORTS';

  const isMatrixView =
    activeTab === 'EQM' || activeTab === 'PRODUCTION' || activeTab === 'QUALITY';

  return (
    <div className="min-h-screen bg-[#F6F2E9] text-[#1A1A1A]">
      {/* VDR 360 Global Dark Navy Top Navigation (Single Navigation Bar, No Extra Sidebar) */}
      <header className="sticky top-0 z-30 border-b-2 border-[#D4AF37]/60 bg-[#0B1D39] text-[#FCF9F2]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          {/* Left: VENDOR 360° Brand + Horizontal Nav Links */}
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('VENDOR_DAILY')}
              className="shrink-0 border-r border-white/20 pr-4 font-editorial text-lg font-extrabold tracking-wide text-[#FCF9F2] whitespace-nowrap cursor-pointer"
            >
              VENDOR 360°
            </button>

            <nav
              className="flex flex-1 items-center gap-1 overflow-x-auto py-0.5 text-xs"
              aria-label="VDR 360 Global Navigation"
            >
              {VDR_NAV_ITEMS.map((item) => {
                const isExactActive = activeTab === item.id;
                const isVendorDailyHighlight =
                  item.id === 'VENDOR_DAILY' && isVendorDailyFamilyActive;
                const active = isExactActive || isVendorDailyHighlight;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      if (item.id === 'VENDOR_DAILY') setVendorFilterId('');
                    }}
                    className={`shrink-0 whitespace-nowrap px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                      isExactActive
                        ? 'bg-[#FCF9F2] font-bold text-[#0B1D39]'
                        : active
                          ? 'border-b-2 border-[#FDE68A] font-bold text-[#FDE68A]'
                          : 'text-[#D6CFC0] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Compact Date, Search, User */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Date Picker */}
            <button
              type="button"
              onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-white/20 bg-[#10284D] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-[#FCF9F2] hover:bg-[#173766] cursor-pointer"
              title="Chọn ngày báo cáo"
            >
              <Calendar className="h-3.5 w-3.5 text-[#FDE68A]" aria-hidden="true" />
              <span>{formatViDate(selectedDate)}</span>
              <ChevronDown className="h-3 w-3 text-[#D6CFC0]" aria-hidden="true" />
            </button>
            <input
              ref={dateInputRef}
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              aria-label="Chọn ngày báo cáo"
              className="sr-only"
            />

            {/* Compact Search */}
            <div className="relative hidden xl:block">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D6CFC0]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm báo cáo..."
                className="h-7 w-40 border border-white/20 bg-[#10284D] pl-8 pr-2.5 text-xs text-[#FCF9F2] placeholder:text-[#A8B6CE] focus:border-[#FDE68A] focus:outline-none"
              />
            </div>

            {/* User Account */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowUserMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-white/20 bg-[#10284D] px-2.5 py-1.5 text-xs text-[#FCF9F2] hover:bg-[#173766] cursor-pointer whitespace-nowrap"
              >
                <span className="max-w-[100px] truncate font-medium">{userDisplayName}</span>
                <ChevronDown className="h-3 w-3 text-[#D6CFC0]" aria-hidden="true" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-1.5 w-60 border border-[#1A1A1A] bg-[#FCF9F2] text-[#1A1A1A] shadow-xl z-50">
                  <div className="border-b border-[#C9C1B0] px-3.5 py-2.5 text-xs">
                    <p className="font-bold">{userDisplayName}</p>
                    <p className="truncate text-[11px] text-[#524D44]">
                      {user ? user.email : 'Demo Mode (dữ liệu tạm trên trình duyệt)'}
                    </p>
                    <p className="mt-1 font-mono text-[10px] font-bold text-[#0B1D39]">
                      ROLE: {currentRole}
                    </p>
                  </div>
                  <div className="p-1.5 text-xs">
                    {user ? (
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left font-medium text-[#B91C1C] hover:bg-[#EFE9DC] cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đăng xuất</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSignIn()}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left font-semibold text-[#0B1D39] hover:bg-[#EFE9DC] cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đăng nhập Google để lưu Cloud</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Broadsheet Container */}
      <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 space-y-4">
        {/* Honest Demo Mode / Seed Banner */}
        {authReady && !user && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#C9C1B0] bg-[#EFE9DC] px-4 py-2 text-xs text-[#2E2A24]">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-[#0B1D39]" aria-hidden="true" />
              <span>
                <strong>Demo Mode:</strong> Đang sử dụng dữ liệu minh họa tại trình duyệt. Đăng nhập Google để lưu danh mục báo cáo và lịch sử nộp lên cơ sở dữ liệu máy chủ.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="inline-flex items-center gap-1.5 bg-[#0B1D39] px-3 py-1 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đăng nhập Google</span>
            </button>
          </div>
        )}

        {user && needsCloudSeed && !isLoadingCloud && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#0B1D39] bg-[#FCF9F2] px-4 py-3 text-xs">
            <div>
              <p className="font-bold text-[#0B1D39]">
                Tài khoản mới chưa có dữ liệu 8 đơn vị & danh mục báo cáo
              </p>
              <p className="text-[#524D44]">
                Bấm khởi tạo để tạo sẵn SEV + 7 Vendor và các form báo cáo EQM, Production, Quality mẫu.
              </p>
            </div>
            <button
              type="button"
              disabled={isSeedingCloud}
              onClick={() => void handleSeedCloudVault()}
              className="bg-[#0B1D39] px-4 py-2 text-xs font-semibold text-[#FCF9F2] hover:bg-[#132E59] disabled:opacity-50 cursor-pointer"
            >
              {isSeedingCloud ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu'}
            </button>
          </div>
        )}

        {(authError || bannerError) && (
          <div className="flex items-center justify-between gap-3 border border-[#B91C1C] bg-[#FEF2F2] px-4 py-2 text-xs text-[#991B1B]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authError || bannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setBannerError(null);
              }}
              className="font-semibold underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {bannerNotice && (
          <div className="flex items-center justify-between gap-3 border border-[#15803D] bg-[#F1F8F3] px-4 py-2 text-xs text-[#14532D]">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="font-semibold underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Views */}
        {(activeTab === 'HOME' || activeTab === 'VENDOR_DAILY') && (
          <VendorDailyFrontPage
            vendors={vendors}
            reportTypes={reportTypes}
            submissions={submissions}
            selectedDate={selectedDate}
            isCloudMode={Boolean(user && isCloudMode)}
            onNavigate={(tab, opts) => {
              setActiveTab(tab);
              if (opts?.period) setActivePeriod(opts.period);
              if (opts?.vendorId !== undefined) setVendorFilterId(opts.vendorId);
            }}
            onOpenSubmission={(sub) => {
              const rt = reportTypes.find((r) => r.id === sub.reportTypeId);
              const v = vendors.find((vd) => vd.id === sub.vendorId);
              if (rt && v) void handleOpenSubmissionDetail(sub, rt, v);
            }}
          />
        )}

        {activeTab === 'CONTROL_TOWER' && (
          <ControlTowerView
            vendors={vendors}
            reportTypes={reportTypes}
            submissions={submissions}
            selectedDate={selectedDate}
            onNavigateModule={(mod) => {
              setActiveTab(mod);
              setActivePeriod('DAILY');
            }}
          />
        )}

        {(activeTab === 'MANPOWER' || activeTab === 'MATERIAL' || activeTab === 'NEW_MODEL') && (
          <DepartmentBriefView
            department={activeTab}
            selectedDate={selectedDate}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'AI_ADVISOR' && (
          <AiAdvisorView
            vendors={vendors}
            reportTypes={reportTypes}
            submissions={submissions}
            selectedDate={selectedDate}
            onNavigateEqm={() => {
              setActiveTab('EQM');
              setActivePeriod('DAILY');
            }}
          />
        )}

        {activeTab === 'REPORTS' && (
          <AdminSettingsView
            vendors={vendors}
            reportTypes={reportTypes}
            submissions={submissions}
            permissions={permissions}
            selectedDate={selectedDate}
            activePeriodKey={activePeriodKey}
            currentRole={currentRole}
            currentAssignedVendorId={currentAssignedVendorId}
            onChangePreviewRole={(role, vId) => {
              setCurrentRole(role);
              setCurrentAssignedVendorId(vId);
            }}
            onSaveReportType={handleSaveReportType}
            onToggleHideReportType={handleToggleHideReportType}
            onReorderReportType={handleReorderReportType}
            onDeleteReportType={handleDeleteReportType}
            onSaveVendor={handleSaveVendor}
            onSavePermission={handleSavePermission}
            onDeletePermission={handleDeletePermission}
            onOpenSubmission={(sub) => {
              const rt = reportTypes.find((r) => r.id === sub.reportTypeId);
              const v = vendors.find((vd) => vd.id === sub.vendorId);
              if (rt && v) void handleOpenSubmissionDetail(sub, rt, v);
            }}
          />
        )}

        {isMatrixView && (
          <div className="space-y-3">
            <EqmHeaderAndPeriodTabs
              activeModule={activeModule}
              activePeriod={activePeriod}
              onSelectPeriod={setActivePeriod}
              totalVendors={matrixCounters.totalVendors}
              submittedCells={matrixCounters.submitted}
              lateCells={matrixCounters.late}
              missingCells={matrixCounters.missing}
              onOpenAdmin={() => setActiveTab('REPORTS')}
            />

            {/* Report Period Control & Filter Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#C9C1B0] bg-[#FCF9F2] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-[11px] font-bold text-[#0B1D39] uppercase">
                  KỲ BÁO CÁO: {activePeriodKey}
                </span>

                {activePeriod === 'HOURLY' && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="hour-slot" className="text-[#524D44]">
                      Khung giờ:
                    </label>
                    <select
                      id="hour-slot"
                      value={selectedHour}
                      onChange={(e) => setSelectedHour(e.target.value)}
                      className="h-7 border border-[#C9C1B0] bg-[#F6F2E9] px-2 font-mono text-xs font-semibold text-[#1A1A1A]"
                    >
                      {['08', '10', '12', '14', '16', '18', '20'].map((hr) => (
                        <option key={hr} value={hr}>
                          {hr}:00
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {activePeriod === 'WEEKLY' && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="week-slot" className="text-[#524D44]">
                      Chọn tuần:
                    </label>
                    <input
                      id="week-slot"
                      type="week"
                      value={selectedWeek}
                      onChange={(e) => setSelectedWeek(e.target.value)}
                      className="h-7 border border-[#C9C1B0] bg-[#F6F2E9] px-2 font-mono text-xs font-semibold text-[#1A1A1A]"
                    />
                  </div>
                )}

                {activePeriod === 'MONTHLY' && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="month-slot" className="text-[#524D44]">
                      Chọn tháng:
                    </label>
                    <input
                      id="month-slot"
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="h-7 border border-[#C9C1B0] bg-[#F6F2E9] px-2 font-mono text-xs font-semibold text-[#1A1A1A]"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={vendorFilterId}
                  onChange={(e) => setVendorFilterId(e.target.value)}
                  className="h-7 border border-[#C9C1B0] bg-[#F6F2E9] px-2.5 text-xs text-[#1A1A1A]"
                >
                  <option value="">Tất cả 8 đơn vị</option>
                  {vendors
                    .filter((v) => v.isActive)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code}
                      </option>
                    ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'submitted' | 'missing' | 'late')
                  }
                  className="h-7 border border-[#C9C1B0] bg-[#F6F2E9] px-2.5 text-xs text-[#1A1A1A]"
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="submitted">Đã nộp đúng hạn</option>
                  <option value="late">Nộp trễ</option>
                  <option value="missing">Chưa nộp</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    if (user) void loadCloudData(user.uid);
                    else setBannerNotice('Đã làm mới ma trận báo cáo.');
                  }}
                  className="inline-flex h-7 items-center gap-1 border border-[#0B1D39] bg-[#F6F2E9] px-2.5 font-mono text-[11px] font-semibold text-[#0B1D39] hover:bg-[#0B1D39] hover:text-[#FCF9F2] cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isLoadingCloud ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>LÀM MỚI</span>
                </button>
              </div>
            </div>

            {/* Report Matrix */}
            <ReportingMatrix
              module={activeModule}
              period={activePeriod}
              vendors={activeVendors}
              reportTypes={matrixReportTypes}
              submissions={filteredMatrixSubmissions}
              periodKey={activePeriodKey}
              uploadProgressMap={uploadProgressMap}
              allowedVendorId={
                currentRole === 'VENDOR_UPLOADER' ? currentAssignedVendorId : ''
              }
              onDropFileToCell={(rt, v, file) => void handleUploadToCell(rt, v, file)}
              onOpenSubmissionDetail={(sub, rt, v) =>
                void handleOpenSubmissionDetail(sub, rt, v)
              }
              onOpenAdminAddReportType={() => setActiveTab('REPORTS')}
            />
          </div>
        )}
      </main>

      {/* Report Detail Modal */}
      <ReportDetailModal
        submission={modalSubmission}
        reportType={modalReportType}
        vendor={modalVendor}
        versions={modalVersions}
        isLoadingVersions={isLoadingVersions}
        canUpload={
          currentRole !== 'VENDOR_UPLOADER' ||
          !currentAssignedVendorId ||
          currentAssignedVendorId === modalVendor?.id
        }
        onClose={() => setDetailTarget(null)}
        onUploadNewVersion={async (file, note) => {
          if (modalReportType && modalVendor) {
            await handleUploadToCell(modalReportType, modalVendor, file, note);
          }
        }}
      />
    </div>
  );
}
