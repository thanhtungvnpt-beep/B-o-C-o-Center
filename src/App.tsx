import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  Database,
  Factory,
  Home,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AdminSettingsView } from './components/AdminSettingsView';
import { ReportDetailModal } from './components/ReportDetailModal';
import { ReportingMatrix } from './components/ReportingMatrix';
import {
  DailyOverview,
  HomeOverview,
  ModuleBannerAndTabs,
  SidebarFactoryIllustration,
  StatsView,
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
  SidebarView,
  UserRole,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultSubmissionVersion,
  VaultUserPermission,
  VaultVendor,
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

const PERIOD_SUBHEADER: Record<ReportPeriod, { title: string; subtitle: string }> = {
  HOURLY: {
    title: 'Hourly Report – Báo cáo theo giờ',
    subtitle: 'Kiểm soát thông số máy và dừng line theo từng khung giờ sản xuất',
  },
  DAILY: {
    title: 'Daily Report – Báo cáo ngày',
    subtitle: 'Báo cáo tình trạng máy móc, bảo trì, sự cố trong ngày',
  },
  WEEKLY: {
    title: 'Weekly Report – Báo cáo tuần',
    subtitle: 'Tổng hợp kế hoạch bảo trì phòng ngừa và hiệu suất OEE trong tuần',
  },
  MONTHLY: {
    title: 'Monthly Report – Báo cáo tháng',
    subtitle: 'Kiểm định an toàn thiết bị, phụ tùng thay thế và báo cáo tổng kết tháng',
  },
};

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Navigation & Filter state
  const [activeView, setActiveView] = useState<SidebarView>('EQM');
  const [activePeriod, setActivePeriod] = useState<ReportPeriod>('DAILY');
  const [selectedDate, setSelectedDate] = useState<string>(DEFAULT_DEMO_DATE);
  const [selectedHour, setSelectedHour] = useState<string>('10');
  const [selectedWeek, setSelectedWeek] = useState<string>(() => getIsoWeekFromDate(DEFAULT_DEMO_DATE));
  const [selectedMonth, setSelectedMonth] = useState<string>(DEFAULT_DEMO_DATE.slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilterId, setVendorFilterId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'missing' | 'late'>('all');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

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

  // Notification & Account popovers
  const [showNotifications, setShowNotifications] = useState(false);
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

  // Period key lookup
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

  // Keep week & month aligned when date changes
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
        // Revert cleanly to local Demo Mode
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

  // Active module for matrix views
  const activeModule: VaultModule =
    activeView === 'PRODUCTION' || activeView === 'QUALITY' ? activeView : 'EQM';

  // Active vendors sorted
  const activeVendors = useMemo(
    () =>
      vendors
        .filter((v) => v.isActive)
        .filter((v) => !vendorFilterId || v.id === vendorFilterId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [vendors, vendorFilterId]
  );

  // Active report types for the matrix
  const matrixReportTypes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reportTypes
      .filter((rt) => rt.module === activeModule && rt.period === activePeriod && !rt.isHidden)
      .filter((rt) => {
        if (!q) return true;
        if (rt.name.toLowerCase().includes(q) || rt.subLabel.toLowerCase().includes(q)) return true;
        // Also match if any submission in this row matches filename
        return submissions.some(
          (s) =>
            s.reportTypeId === rt.id &&
            s.periodKey === activePeriodKey &&
            s.fileName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [reportTypes, activeModule, activePeriod, searchQuery, submissions, activePeriodKey]);

  // Filter submissions for status filter (note: matrix still shows matching rows/status)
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

  // Banner vendor compliance summary for current module + period
  const bannerVendorStats = useMemo(() => {
    const allActive = vendors.filter((v) => v.isActive);
    const activeTypes = reportTypes.filter(
      (rt) => rt.module === activeModule && rt.period === activePeriod && !rt.isHidden
    );
    if (activeTypes.length === 0) {
      return { total: allActive.length, completed: 0, missing: allActive.length };
    }
    let completed = 0;
    for (const v of allActive) {
      const submittedForVendor = activeTypes.filter((rt) =>
        submissions.some(
          (s) =>
            s.module === activeModule &&
            s.period === activePeriod &&
            s.periodKey === activePeriodKey &&
            s.reportTypeId === rt.id &&
            s.vendorId === v.id
        )
      ).length;
      if (submittedForVendor === activeTypes.length) completed += 1;
    }
    return {
      total: allActive.length,
      completed,
      missing: Math.max(0, allActive.length - completed),
    };
  }, [vendors, reportTypes, submissions, activeModule, activePeriod, activePeriodKey]);

  // Notifications: Missing & Late items for active module + period
  const controlAlerts = useMemo(() => {
    const allActiveVendors = vendors.filter((v) => v.isActive);
    const activeTypes = reportTypes.filter(
      (rt) => rt.module === activeModule && rt.period === activePeriod && !rt.isHidden
    );
    const alerts: {
      id: string;
      type: 'late' | 'missing';
      vendor: VaultVendor;
      reportType: VaultReportType;
      submission?: VaultSubmission;
    }[] = [];

    for (const rt of activeTypes) {
      for (const v of allActiveVendors) {
        const sub = submissions.find(
          (s) =>
            s.module === activeModule &&
            s.period === activePeriod &&
            s.periodKey === activePeriodKey &&
            s.reportTypeId === rt.id &&
            s.vendorId === v.id
        );
        if (!sub) {
          alerts.push({ id: `miss_${rt.id}_${v.id}`, type: 'missing', vendor: v, reportType: rt });
        } else if (sub.status === 'late') {
          alerts.push({
            id: `late_${sub.id}`,
            type: 'late',
            vendor: v,
            reportType: rt,
            submission: sub,
          });
        }
      }
    }
    return alerts;
  }, [vendors, reportTypes, submissions, activeModule, activePeriod, activePeriodKey]);

  // Upload file into a matrix cell (or as a new version inside modal)
  const handleUploadToCell = async (
    reportType: VaultReportType,
    vendor: VaultVendor,
    file: File,
    note?: string
  ) => {
    setBannerError(null);
    setBannerNotice(null);

    if (currentRole === 'VENDOR_UPLOADER' && currentAssignedVendorId && currentAssignedVendorId !== vendor.id) {
      setBannerError(`Tài khoản hiện tại chỉ được phép nộp báo cáo cho đơn vị được phân quyền.`);
      return;
    }

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setBannerError(
        `Định dạng tệp "${file.name}" không được hỗ trợ. Vui lòng chọn PDF, Excel, Word hoặc hình ảnh.`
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
        user?.displayName || user?.email?.split('@')[0] || (currentRole === 'VENDOR_UPLOADER' ? `Nhân viên ${vendor.code}` : 'Tùn Ngo');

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
        // Demo Mode local state + real server file storage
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
          ? `Đã cập nhật phiên bản mới cho ${vendor.code} – ${reportType.name} (phiên bản cũ vẫn được lưu).`
          : `Đã lưu báo cáo ${vendor.code} – ${reportType.name}${status === 'late' ? ' (ghi nhận nộp trễ)' : ''}.`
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

  // Open detail modal for a submission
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

  // Admin handlers: Report Types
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
    const orderB = target.sortOrder === orderA ? (direction === 'up' ? orderA - 1 : orderA + 1) : target.sortOrder;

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
    input: { code: string; name: string; badgeColor: string; isCentral: boolean; isActive: boolean; sortOrder: number }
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

  // Active detail modal objects
  const modalSubmission = detailTarget
    ? submissions.find((s) => s.id === detailTarget.submissionId) ?? null
    : null;
  const modalReportType = detailTarget
    ? reportTypes.find((r) => r.id === detailTarget.reportTypeId) ?? null
    : null;
  const modalVendor = detailTarget
    ? vendors.find((v) => v.id === detailTarget.vendorId) ?? null
    : null;

  const navItems: {
    id: SidebarView;
    label: string;
    sub?: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'HOME', label: 'Trang chủ', icon: Home },
    { id: 'DAILY_OVERVIEW', label: 'Báo cáo hàng ngày', icon: ClipboardList },
    { id: 'PRODUCTION', label: 'Sản xuất', icon: Factory },
    { id: 'EQM', label: 'EQM', sub: 'Báo cáo thiết bị', icon: Settings },
    { id: 'QUALITY', label: 'Chất lượng', icon: ShieldCheck },
    { id: 'STATS', label: 'Thống kê', icon: BarChart3 },
    { id: 'SETTINGS', label: 'Cài đặt', icon: SlidersHorizontal },
  ];

  const userDisplayName = user?.displayName || user?.email?.split('@')[0] || 'Tùn Ngo';
  const userInitials = userDisplayName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'TN';

  const periodHeading = PERIOD_SUBHEADER[activePeriod];

  return (
    <div className="min-h-screen flex bg-[#EEF4FC] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Left Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[228px] shrink-0 flex-col justify-between bg-gradient-to-b from-[#0A1E3F] via-[#0B2249] to-[#081736] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col">
          {/* Sidebar Brand Spacer / Mobile Close */}
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1D70F5] text-white shadow-sm">
                <Factory className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <span className="block font-display text-sm font-bold tracking-wide text-white">
                  VENDOR DAILY
                </span>
                <span className="block text-[10px] text-blue-200/80">Report Vault</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              className="rounded-md p-1 text-blue-200 hover:bg-white/10 lg:hidden"
              aria-label="Đóng menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="mt-3 space-y-1 px-3" aria-label="Điều hướng chính">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setIsMobileSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#1E75FF] to-[#1458CC] text-white shadow-md shadow-blue-950/50'
                      : 'text-blue-100/85 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-white' : 'text-blue-300/85'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block font-display text-[13px] font-semibold leading-tight">
                      {item.label}
                    </span>
                    {item.sub && (
                      <span
                        className={`block text-[11px] leading-tight ${
                          isActive ? 'text-blue-100' : 'text-blue-300/70'
                        }`}
                      >
                        {item.sub}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Industrial Skyline & Tagline */}
        <div className="relative mt-6 overflow-hidden border-t border-white/10 pt-2">
          <SidebarFactoryIllustration />
          <div className="px-4 pb-4 pt-1">
            <p className="font-display text-sm font-semibold italic leading-snug text-blue-100/90">
              Together
              <br />
              for Smart
              <br />
              Production
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Dark Navy Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 bg-gradient-to-r from-[#091B3A] via-[#0D254E] to-[#0E2852] px-4 text-white shadow-sm sm:px-6">
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-blue-100 hover:bg-white/10 lg:hidden cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden sm:block">
              <p className="font-display text-[15px] font-bold tracking-wide text-white leading-none">
                VENDOR DAILY
              </p>
              <p className="mt-1 text-[11px] text-blue-200/80 leading-none">
                Production · EQM · Quality
              </p>
            </div>

            {/* Date Picker matching reference */}
            <div className="relative">
              <button
                type="button"
                onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
                className="flex items-center gap-2.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-left hover:bg-white/12 cursor-pointer"
              >
                <Calendar className="h-4 w-4 text-blue-300" aria-hidden="true" />
                <div className="leading-tight">
                  <span className="block text-[10px] text-blue-200/80">Ngày báo cáo</span>
                  <span className="flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-white">
                    {formatViDate(selectedDate)}
                    <ChevronDown className="h-3 w-3 text-blue-200" aria-hidden="true" />
                  </span>
                </div>
              </button>
              <input
                ref={dateInputRef}
                type="date"
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                aria-label="Chọn ngày báo cáo"
                className="sr-only"
              />
            </div>
          </div>

          {/* Search Input */}
          <div className="hidden md:flex flex-1 max-w-md mx-2">
            <div className="relative w-full">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-200/75"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm báo cáo..."
                className="h-9 w-full rounded-full border border-white/15 bg-white/10 pl-10 pr-4 text-xs text-white placeholder:text-blue-200/70 focus:border-blue-400 focus:bg-white/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Right Controls: Notifications & User Account */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((v) => !v);
                  setShowUserMenu(false);
                }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-blue-100 hover:bg-white/18 cursor-pointer"
                aria-label="Thông báo kiểm soát báo cáo"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {controlAlerts.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                    {controlAlerts.length > 99 ? '99+' : controlAlerts.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs font-semibold text-slate-800">
                      Kiểm soát thiếu / trễ ({activeModule} · {activePeriod})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {controlAlerts.length === 0 ? (
                      <div className="p-4 text-center text-xs text-emerald-700">
                        Tất cả đơn vị đã nộp đúng hạn!
                      </div>
                    ) : (
                      controlAlerts.slice(0, 12).map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            setActiveView(activeModule);
                            setShowNotifications(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-blue-50/50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {alert.vendor.code} · {alert.reportType.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Hạn nộp: {alert.reportType.deadlineTime}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                              alert.type === 'late'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {alert.type === 'late' ? 'Nộp trễ' : 'Chưa nộp'}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Account Chip */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu((v) => !v);
                  setShowNotifications(false);
                }}
                className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 hover:bg-white/18 cursor-pointer"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={userDisplayName}
                    className="h-7 w-7 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1D70F5] font-display text-xs font-bold text-white">
                    {userInitials}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[120px] truncate text-xs font-medium text-white">
                  {userDisplayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-blue-200" aria-hidden="true" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl z-50">
                  <div className="border-b border-slate-100 px-4 py-3 text-xs">
                    <p className="font-semibold text-slate-900">{userDisplayName}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {user ? user.email : 'Chế độ Demo (lưu tạm cục bộ)'}
                    </p>
                    <p className="mt-1 font-mono text-[10px] font-semibold text-blue-700">
                      Vai trò: {currentRole}
                    </p>
                  </div>
                  <div className="p-2 space-y-1 text-xs">
                    {user ? (
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đăng xuất</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSignIn()}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đăng nhập Google để đồng bộ</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Area */}
        <main className="flex-1 p-4 sm:p-5 space-y-4">
          {/* Honest Demo Mode / Seed Cloud Banner */}
          {authReady && !user && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white/90 px-4 py-2 text-xs text-slate-700 shadow-2xs">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-slate-900">Demo Mode:</strong> Đang hiển thị dữ liệu mẫu để trải nghiệm kéo thả & xem báo cáo. Đăng nhập Google để lưu cấu hình và lịch sử nộp lên máy chủ.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D70F5] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng nhập Google</span>
              </button>
            </div>
          )}

          {user && needsCloudSeed && !isLoadingCloud && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950">
              <div>
                <p className="font-semibold">Tài khoản mới chưa có danh mục Vendor & Loại báo cáo</p>
                <p className="text-blue-800">
                  Nhấn nút bên cạnh để khởi tạo nhanh 8 đơn vị (SEV + 7 Vendor) và danh mục báo cáo mẫu vào cơ sở dữ liệu.
                </p>
              </div>
              <button
                type="button"
                disabled={isSeedingCloud}
                onClick={() => void handleSeedCloudVault()}
                className="rounded-lg bg-[#1D70F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isSeedingCloud ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu'}
              </button>
            </div>
          )}

          {(authError || bannerError) && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{authError || bannerError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setBannerError(null);
                }}
                className="text-red-700 hover:underline cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {bannerNotice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="text-emerald-700 hover:underline cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* Active View Router */}
          {activeView === 'HOME' && (
            <HomeOverview
              vendors={vendors}
              reportTypes={reportTypes}
              submissions={submissions}
              selectedDate={selectedDate}
              onNavigateView={(view, period) => {
                setActiveView(view);
                if (period) setActivePeriod(period);
              }}
            />
          )}

          {activeView === 'DAILY_OVERVIEW' && (
            <DailyOverview
              vendors={vendors}
              reportTypes={reportTypes}
              submissions={submissions}
              selectedDate={selectedDate}
              onNavigateView={(view, period) => {
                setActiveView(view);
                if (period) setActivePeriod(period);
              }}
            />
          )}

          {activeView === 'STATS' && (
            <StatsView
              vendors={vendors}
              reportTypes={reportTypes}
              submissions={submissions}
              periodKeyMap={periodKeyMap}
            />
          )}

          {activeView === 'SETTINGS' && (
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

          {(activeView === 'EQM' || activeView === 'PRODUCTION' || activeView === 'QUALITY') && (
            <>
              <ModuleBannerAndTabs
                activeModule={activeModule}
                activePeriod={activePeriod}
                onSelectPeriod={setActivePeriod}
                totalVendors={bannerVendorStats.total}
                submittedVendorsCount={bannerVendorStats.completed}
                missingVendorsCount={bannerVendorStats.missing}
              />

              {/* Period Subheader & Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4E2F4] bg-white px-4 py-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#1D70F5]">
                    <CalendarCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0A2558]">
                      {periodHeading.title}
                    </h2>
                    <p className="text-xs text-slate-500">{periodHeading.subtitle}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Sub-period picker when Hourly / Weekly / Monthly */}
                  {activePeriod === 'HOURLY' && (
                    <select
                      value={selectedHour}
                      onChange={(e) => setSelectedHour(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold text-slate-800"
                    >
                      {['08', '10', '12', '14', '16', '18', '20'].map((hr) => (
                        <option key={hr} value={hr}>
                          Ca {hr}:00
                        </option>
                      ))}
                    </select>
                  )}
                  {activePeriod === 'WEEKLY' && (
                    <input
                      type="week"
                      value={selectedWeek}
                      onChange={(e) => setSelectedWeek(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold text-slate-800"
                    />
                  )}
                  {activePeriod === 'MONTHLY' && (
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold text-slate-800"
                    />
                  )}

                  {/* Vendor Filter */}
                  <select
                    value={vendorFilterId}
                    onChange={(e) => setVendorFilterId(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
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

                  {/* Status Filter */}
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | 'submitted' | 'missing' | 'late')
                    }
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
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
                      else setBannerNotice('Đã làm mới bảng báo cáo.');
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-[#F4F8FF] px-3 text-xs font-semibold text-[#1D70F5] hover:bg-blue-100/70 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Làm mới</span>
                  </button>
                </div>
              </div>

              {/* Reporting Matrix */}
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
                onOpenAdminAddReportType={() => setActiveView('SETTINGS')}
              />
            </>
          )}
        </main>
      </div>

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
