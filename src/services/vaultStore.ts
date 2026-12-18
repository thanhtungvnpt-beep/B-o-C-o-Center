import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_REPORT_TYPES_SEED,
  DEFAULT_USER_PERMISSIONS_SEED,
  DEFAULT_VENDORS_SEED,
} from '../data/vaultSeed';
import type {
  ReportIconKey,
  ReportPeriod,
  SubmissionStatus,
  UserRole,
  VaultModule,
  VaultReportType,
  VaultSubmission,
  VaultSubmissionVersion,
  VaultUserPermission,
  VaultVendor,
} from '../types/vault';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export interface UploadedFileResponse {
  fileId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileUrl: string;
}

export function uploadFileWithProgress(
  file: File,
  onProgress: (percent: number) => void
): Promise<UploadedFileResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/vault/upload', true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-Mime-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve(data as UploadedFileResponse);
        } else {
          reject(new Error(data.error || `Tải lên thất bại (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Lỗi phản hồi từ máy chủ (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Mất kết nối khi đang tải tệp lên máy chủ.'));
    };

    xhr.send(file);
  });
}

export function evaluateSubmissionStatus(
  reportDate: string,
  deadlineTime: string
): SubmissionStatus {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (reportDate < todayStr) return 'late';
  if (reportDate > todayStr) return 'submitted';

  const [hh, mm] = (deadlineTime || '17:30').split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 'submitted';
  const deadlineMinutes = hh * 60 + mm;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes > deadlineMinutes ? 'late' : 'submitted';
}

export async function listVaultVendors(uid: string): Promise<VaultVendor[]> {
  const path = 'vaultVendors';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(50))
    );
    const list: VaultVendor[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        code: String(data.code || ''),
        name: String(data.name || ''),
        badgeColor: String(data.badgeColor || '#1D70F5'),
        isCentral: Boolean(data.isCentral),
        isActive: data.isActive !== false,
        sortOrder: Number(data.sortOrder ?? 0),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
        isCloudSynced: true,
      };
    });
    list.sort((a, b) => a.sortOrder - b.sortOrder);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listVaultReportTypes(uid: string): Promise<VaultReportType[]> {
  const path = 'vaultReportTypes';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(100))
    );
    const list: VaultReportType[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        module: (data.module || 'EQM') as VaultModule,
        period: (data.period || 'DAILY') as ReportPeriod,
        name: String(data.name || ''),
        subLabel: String(data.subLabel || ''),
        description: String(data.description || ''),
        iconKey: (data.iconKey || 'clipboard') as ReportIconKey,
        deadlineTime: String(data.deadlineTime || '17:00'),
        windowStart: String(data.windowStart || '08:00'),
        windowEnd: String(data.windowEnd || '18:00'),
        isHidden: Boolean(data.isHidden),
        sortOrder: Number(data.sortOrder ?? 0),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
        isCloudSynced: true,
      };
    });
    list.sort((a, b) => a.sortOrder - b.sortOrder);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listVaultSubmissions(uid: string): Promise<VaultSubmission[]> {
  const path = 'vaultSubmissions';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(200))
    );
    const list: VaultSubmission[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        module: (data.module || 'EQM') as VaultModule,
        period: (data.period || 'DAILY') as ReportPeriod,
        periodKey: String(data.periodKey || ''),
        reportDate: String(data.reportDate || ''),
        reportTypeId: String(data.reportTypeId || ''),
        vendorId: String(data.vendorId || ''),
        status: data.status === 'late' ? 'late' : 'submitted',
        isDuplicate: Boolean(data.isDuplicate),
        fileName: String(data.fileName || ''),
        fileSize: Number(data.fileSize || 0),
        mimeType: String(data.mimeType || 'application/octet-stream'),
        fileUrl: String(data.fileUrl || ''),
        uploadedBy: String(data.uploadedBy || 'Nhân viên'),
        uploadedAt: toIso(data.uploadedAt),
        versionCount: Number(data.versionCount || 1),
        note: typeof data.note === 'string' ? data.note : undefined,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
        isCloudSynced: true,
      };
    });
    list.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSubmissionVersions(
  uid: string,
  submissionId: string
): Promise<VaultSubmissionVersion[]> {
  const path = `vaultSubmissions/${submissionId}/versions`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(50))
    );
    const list: VaultSubmissionVersion[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        submissionId: String(data.submissionId || submissionId),
        versionNumber: Number(data.versionNumber || 1),
        fileName: String(data.fileName || ''),
        fileSize: Number(data.fileSize || 0),
        mimeType: String(data.mimeType || 'application/octet-stream'),
        fileUrl: String(data.fileUrl || ''),
        uploadedBy: String(data.uploadedBy || 'Nhân viên'),
        status: data.status === 'late' ? 'late' : 'submitted',
        note: typeof data.note === 'string' ? data.note : undefined,
        createdAt: toIso(data.createdAt),
      };
    });
    list.sort((a, b) => b.versionNumber - a.versionNumber);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listVaultUserPermissions(uid: string): Promise<VaultUserPermission[]> {
  const path = 'vaultUserPermissions';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        displayName: String(data.displayName || ''),
        email: String(data.email || ''),
        role: (data.role || 'VENDOR_UPLOADER') as UserRole,
        assignedVendorId: String(data.assignedVendorId || ''),
        allowedModules: Array.isArray(data.allowedModules)
          ? (data.allowedModules as VaultModule[])
          : ['EQM'],
        isActive: data.isActive !== false,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
        isCloudSynced: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedInitialVaultInFirestore(uid: string): Promise<{
  vendors: VaultVendor[];
  reportTypes: VaultReportType[];
  permissions: VaultUserPermission[];
}> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();

  const vendors: VaultVendor[] = DEFAULT_VENDORS_SEED.map((v) => {
    const id = `${v.id}_${uid.slice(0, 6)}`;
    batch.set(doc(db, 'vaultVendors', id), {
      ownerId: uid,
      code: v.code,
      name: v.name,
      badgeColor: v.badgeColor,
      isCentral: v.isCentral,
      isActive: v.isActive,
      sortOrder: v.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...v, id, ownerId: uid, createdAt: nowIso, updatedAt: nowIso, isCloudSynced: true };
  });

  const reportTypes: VaultReportType[] = DEFAULT_REPORT_TYPES_SEED.map((rt) => {
    const id = `${rt.id}_${uid.slice(0, 6)}`;
    batch.set(doc(db, 'vaultReportTypes', id), {
      ownerId: uid,
      module: rt.module,
      period: rt.period,
      name: rt.name,
      subLabel: rt.subLabel,
      description: rt.description,
      iconKey: rt.iconKey,
      deadlineTime: rt.deadlineTime,
      windowStart: rt.windowStart,
      windowEnd: rt.windowEnd,
      isHidden: rt.isHidden,
      sortOrder: rt.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...rt, id, ownerId: uid, createdAt: nowIso, updatedAt: nowIso, isCloudSynced: true };
  });

  const permissions: VaultUserPermission[] = DEFAULT_USER_PERMISSIONS_SEED.map((p) => {
    const id = `${p.id}_${uid.slice(0, 6)}`;
    const mappedVendor = p.assignedVendorId ? `${p.assignedVendorId}_${uid.slice(0, 6)}` : '';
    batch.set(doc(db, 'vaultUserPermissions', id), {
      ownerId: uid,
      displayName: p.displayName,
      email: p.email,
      role: p.role,
      assignedVendorId: mappedVendor,
      allowedModules: p.allowedModules,
      isActive: p.isActive,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...p,
      id,
      ownerId: uid,
      assignedVendorId: mappedVendor,
      createdAt: nowIso,
      updatedAt: nowIso,
      isCloudSynced: true,
    };
  });

  try {
    await batch.commit();
    return { vendors, reportTypes, permissions };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'vaultSeed');
  }
}

export async function saveSubmissionToFirestore(params: {
  uid: string;
  existingSubmission: VaultSubmission | null;
  module: VaultModule;
  period: ReportPeriod;
  periodKey: string;
  reportDate: string;
  reportTypeId: string;
  vendorId: string;
  status: SubmissionStatus;
  isDuplicate: boolean;
  fileInfo: UploadedFileResponse;
  uploadedBy: string;
  note?: string;
}): Promise<{ submission: VaultSubmission; newVersion: VaultSubmissionVersion }> {
  const {
    uid,
    existingSubmission,
    module,
    period,
    periodKey,
    reportDate,
    reportTypeId,
    vendorId,
    status,
    isDuplicate,
    fileInfo,
    uploadedBy,
    note,
  } = params;

  const submissionId = existingSubmission?.id ?? makeId('sub');
  const nextVersionNum = existingSubmission ? existingSubmission.versionCount + 1 : 1;
  const versionId = makeId(`v${nextVersionNum}`);
  const cleanNote = note?.trim().slice(0, 500);
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  const subRef = doc(db, 'vaultSubmissions', submissionId);
  const verRef = doc(db, 'vaultSubmissions', submissionId, 'versions', versionId);

  if (existingSubmission && existingSubmission.isCloudSynced) {
    const updatePayload: Record<string, unknown> = {
      status,
      isDuplicate,
      fileName: fileInfo.fileName.slice(0, 255),
      fileSize: fileInfo.fileSize,
      mimeType: fileInfo.mimeType.slice(0, 150),
      fileUrl: fileInfo.fileUrl.slice(0, 500),
      uploadedBy: uploadedBy.slice(0, 120),
      uploadedAt: serverTimestamp(),
      versionCount: nextVersionNum,
      updatedAt: serverTimestamp(),
    };
    if (cleanNote) updatePayload.note = cleanNote;
    batch.update(subRef, updatePayload);
  } else {
    const createPayload: Record<string, unknown> = {
      ownerId: uid,
      module,
      period,
      periodKey: periodKey.slice(0, 40),
      reportDate: reportDate.slice(0, 20),
      reportTypeId,
      vendorId,
      status,
      isDuplicate,
      fileName: fileInfo.fileName.slice(0, 255),
      fileSize: fileInfo.fileSize,
      mimeType: fileInfo.mimeType.slice(0, 150),
      fileUrl: fileInfo.fileUrl.slice(0, 500),
      uploadedBy: uploadedBy.slice(0, 120),
      uploadedAt: serverTimestamp(),
      versionCount: nextVersionNum,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanNote) createPayload.note = cleanNote;
    batch.set(subRef, createPayload);
  }

  const versionPayload: Record<string, unknown> = {
    ownerId: uid,
    submissionId,
    versionNumber: nextVersionNum,
    fileName: fileInfo.fileName.slice(0, 255),
    fileSize: fileInfo.fileSize,
    mimeType: fileInfo.mimeType.slice(0, 150),
    fileUrl: fileInfo.fileUrl.slice(0, 500),
    uploadedBy: uploadedBy.slice(0, 120),
    status,
    createdAt: serverTimestamp(),
  };
  if (cleanNote) versionPayload.note = cleanNote;
  batch.set(verRef, versionPayload);

  try {
    await batch.commit();
    return {
      submission: {
        id: submissionId,
        ownerId: uid,
        module,
        period,
        periodKey,
        reportDate,
        reportTypeId,
        vendorId,
        status,
        isDuplicate,
        fileName: fileInfo.fileName,
        fileSize: fileInfo.fileSize,
        mimeType: fileInfo.mimeType,
        fileUrl: fileInfo.fileUrl,
        uploadedBy,
        uploadedAt: nowIso,
        versionCount: nextVersionNum,
        note: cleanNote,
        createdAt: existingSubmission?.createdAt ?? nowIso,
        updatedAt: nowIso,
        isCloudSynced: true,
      },
      newVersion: {
        id: versionId,
        ownerId: uid,
        submissionId,
        versionNumber: nextVersionNum,
        fileName: fileInfo.fileName,
        fileSize: fileInfo.fileSize,
        mimeType: fileInfo.mimeType,
        fileUrl: fileInfo.fileUrl,
        uploadedBy,
        status,
        note: cleanNote,
        createdAt: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vaultSubmissions/${submissionId}`);
  }
}

export async function createReportTypeInFirestore(
  uid: string,
  input: Omit<VaultReportType, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
): Promise<VaultReportType> {
  const id = makeId('rt');
  const path = `vaultReportTypes/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      module: input.module,
      period: input.period,
      name: input.name.trim().slice(0, 120),
      subLabel: input.subLabel.trim().slice(0, 120),
      description: input.description.trim().slice(0, 500),
      iconKey: input.iconKey,
      deadlineTime: input.deadlineTime.slice(0, 10),
      windowStart: input.windowStart.slice(0, 10),
      windowEnd: input.windowEnd.slice(0, 10),
      isHidden: input.isHidden,
      sortOrder: input.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return { ...input, id, ownerId: uid, createdAt: nowIso, updatedAt: nowIso, isCloudSynced: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReportTypeInFirestore(
  id: string,
  input: Omit<VaultReportType, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
): Promise<void> {
  const path = `vaultReportTypes/${id}`;
  try {
    await updateDoc(doc(db, path), {
      module: input.module,
      period: input.period,
      name: input.name.trim().slice(0, 120),
      subLabel: input.subLabel.trim().slice(0, 120),
      description: input.description.trim().slice(0, 500),
      iconKey: input.iconKey,
      deadlineTime: input.deadlineTime.slice(0, 10),
      windowStart: input.windowStart.slice(0, 10),
      windowEnd: input.windowEnd.slice(0, 10),
      isHidden: input.isHidden,
      sortOrder: input.sortOrder,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReportTypeInFirestore(id: string): Promise<void> {
  const path = `vaultReportTypes/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveVendorInFirestore(
  uid: string,
  vendor: VaultVendor | null,
  input: { code: string; name: string; badgeColor: string; isCentral: boolean; isActive: boolean; sortOrder: number }
): Promise<VaultVendor> {
  if (vendor && vendor.isCloudSynced) {
    const path = `vaultVendors/${vendor.id}`;
    try {
      await updateDoc(doc(db, path), {
        code: input.code.trim().slice(0, 40),
        name: input.name.trim().slice(0, 120),
        badgeColor: input.badgeColor.slice(0, 30),
        isCentral: input.isCentral,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        updatedAt: serverTimestamp(),
      });
      return { ...vendor, ...input, updatedAt: new Date().toISOString() };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = makeId('v');
    const path = `vaultVendors/${id}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: uid,
        code: input.code.trim().slice(0, 40),
        name: input.name.trim().slice(0, 120),
        badgeColor: input.badgeColor.slice(0, 30),
        isCentral: input.isCentral,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const nowIso = new Date().toISOString();
      return { ...input, id, ownerId: uid, createdAt: nowIso, updatedAt: nowIso, isCloudSynced: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function savePermissionInFirestore(
  uid: string,
  input: Omit<VaultUserPermission, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isCloudSynced'>
): Promise<VaultUserPermission> {
  const id = makeId('perm');
  const path = `vaultUserPermissions/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      displayName: input.displayName.trim().slice(0, 120),
      email: input.email.trim().slice(0, 160),
      role: input.role,
      assignedVendorId: input.assignedVendorId,
      allowedModules: input.allowedModules,
      isActive: input.isActive,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return { ...input, id, ownerId: uid, createdAt: nowIso, updatedAt: nowIso, isCloudSynced: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePermissionInFirestore(id: string): Promise<void> {
  const path = `vaultUserPermissions/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
