import * as defaultApi from '../services/supabaseApi';
import {
  buildZipBlob,
  sanitizeZipEntryPath,
  deduplicateZipPath,
  buildAttachmentManifestCsv
} from './zipArchiveUtils';

const textEncoder = new TextEncoder();

const getBangkokDateStamp = (now = new Date()) => {
  const dateObj = now instanceof Date ? now : new Date(now);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  const shifted = new Date(dateObj.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
};

const DISCIPLINE_TYPE_LABELS = {
  late: 'มาสาย',
  absent: 'ขาดงาน',
  verbal_warning: 'ใบเตือนด้วยวาจา',
  written_warning: 'ใบเตือนลายลักษณ์อักษร',
  suspension: 'พักงาน'
};

const createAbortError = () => {
  const err = new Error('ยกเลิกการดาวน์โหลดแล้ว');
  err.name = 'AbortError';
  return err;
};

const blobToUint8Array = async (blobOrBytes) => {
  if (blobOrBytes instanceof Uint8Array) return blobOrBytes;
  if (blobOrBytes instanceof ArrayBuffer) return new Uint8Array(blobOrBytes);
  if (typeof blobOrBytes?.arrayBuffer === 'function') {
    const buf = await blobOrBytes.arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error('รูปแบบข้อมูลไฟล์ไม่ถูกต้อง');
};

/**
 * ดาวน์โหลดเอกสารทั้งหมดใน Supabase Storage Bucket (attachments) แล้วแพ็กเป็นไฟล์ .zip
 * พร้อมแยกโฟลเดอร์ระหว่างไฟล์ที่ผูกกับใบลา/ใบเตือนที่เก็บไว้ กับไฟล์เก่าพร้อมลบ และแนบสารบัญ CSV
 */
export const downloadAllAttachmentsAsZip = async ({
  requests = [],
  users = [],
  onProgress,
  signal,
  now = new Date(),
  concurrency = 4,
  apiClient = defaultApi
} = {}) => {
  if (signal?.aborted) throw createAbortError();

  const { allPaths = [], retainedSet = new Set(), disciplineRows = [] } =
    await apiClient.fetchAttachmentBackupContext(now);

  if (signal?.aborted) throw createAbortError();
  if (!Array.isArray(allPaths) || allPaths.length === 0) {
    throw new Error('ไม่พบไฟล์เอกสารแนบใน Storage Bucket');
  }

  // Map user ID -> fullname
  const userNameMap = new Map();
  for (const u of users || []) {
    if (u?.id) userNameMap.set(u.id, u.fullname || u.email || u.id);
  }

  // Build metadata lookup by Storage path
  const extractPath = apiClient.extractAttachmentStoragePath || ((url) => url || '');
  const metadataByPath = new Map();

  for (const req of requests || []) {
    const attachments = Array.isArray(req?.attachments) ? req.attachments : [];
    for (const att of attachments) {
      const storagePath = extractPath(att?.file_url);
      if (!storagePath || metadataByPath.has(storagePath)) continue;
      metadataByPath.set(storagePath, {
        category: 'เอกสารแนบใบลา',
        reference: req.id || '',
        employeeName: userNameMap.get(req.user_id) || req.user_id || '',
        detail: [req.leave_type, req.date_start].filter(Boolean).join(' / ')
      });
    }
  }

  for (const rec of disciplineRows || []) {
    const storagePath = extractPath(rec?.attachment_url);
    if (!storagePath || metadataByPath.has(storagePath)) continue;
    const typeLabel = DISCIPLINE_TYPE_LABELS[rec.record_type] || rec.record_type || 'เอกสารวินัย';
    metadataByPath.set(storagePath, {
      category: 'เอกสารใบเตือน/พักงาน',
      reference: rec.id || '',
      employeeName: userNameMap.get(rec.user_id) || rec.user_id || '',
      detail: [typeLabel, rec.record_date].filter(Boolean).join(' / ')
    });
  }

  const total = allPaths.length;
  const results = new Array(total);
  let completed = 0;
  let failed = 0;
  let downloadedBytes = 0;
  let cursor = 0;

  onProgress?.({
    stage: 'downloading',
    completed: 0,
    total,
    failed: 0,
    downloadedBytes: 0,
    currentPath: ''
  });

  const downloadWithRetry = async (storagePath) => {
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) throw createAbortError();
      try {
        const blob = await apiClient.downloadAttachmentFileBlob(storagePath);
        if (signal?.aborted) throw createAbortError();
        return await blobToUint8Array(blob);
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw createAbortError();
        lastError = err;
      }
    }
    throw lastError;
  };

  const workerCount = Math.max(1, Math.min(Number(concurrency) || 4, total));
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < total) {
      if (signal?.aborted) throw createAbortError();
      const idx = cursor++;
      const storagePath = allPaths[idx];
      const isRetained = retainedSet.has(storagePath);
      const folderPrefix = isRetained
        ? '01_เอกสารที่ผูกกับใบลา-ใบเตือน'
        : '02_ไฟล์เก่าพร้อมลบ';
      const meta = metadataByPath.get(storagePath) || {
        category: isRetained ? 'เอกสารที่เก็บไว้' : 'ไฟล์เก่า/ไม่มีใบลาอ้างอิง',
        reference: '',
        employeeName: '',
        detail: ''
      };

      try {
        const data = await downloadWithRetry(storagePath);
        downloadedBytes += data.byteLength;
        results[idx] = {
          ok: true,
          storagePath,
          folderPrefix,
          data,
          sizeBytes: data.byteLength,
          meta
        };
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw createAbortError();
        failed += 1;
        results[idx] = {
          ok: false,
          storagePath,
          folderPrefix,
          data: null,
          sizeBytes: 0,
          errorMessage: err?.message || 'ดาวน์โหลดไม่สำเร็จ',
          meta
        };
      }

      completed += 1;
      onProgress?.({
        stage: 'downloading',
        completed,
        total,
        failed,
        downloadedBytes,
        currentPath: storagePath
      });
    }
  });

  await Promise.all(workers);
  if (signal?.aborted) throw createAbortError();

  const usedZipPaths = new Set();
  const manifestRows = [];
  const fileEntries = [];
  const failedItems = [];

  for (const res of results) {
    if (!res) continue;
    if (res.ok) {
      const zipPath = deduplicateZipPath(
        `${res.folderPrefix}/${sanitizeZipEntryPath(res.storagePath)}`,
        usedZipPaths
      );
      fileEntries.push({ path: zipPath, data: res.data });
      manifestRows.push({
        zipPath,
        storagePath: res.storagePath,
        category: res.meta.category,
        reference: res.meta.reference,
        employeeName: res.meta.employeeName,
        detail: res.meta.detail,
        sizeBytes: res.sizeBytes,
        status: 'สำเร็จ'
      });
    } else {
      failedItems.push({ path: res.storagePath, error: res.errorMessage });
      manifestRows.push({
        zipPath: '(ไม่สำเร็จ)',
        storagePath: res.storagePath,
        category: res.meta.category,
        reference: res.meta.reference,
        employeeName: res.meta.employeeName,
        detail: res.meta.detail,
        sizeBytes: 0,
        status: `ล้มเหลว: ${res.errorMessage}`
      });
    }
  }

  onProgress?.({
    stage: 'zipping',
    completed: total,
    total,
    failed,
    downloadedBytes,
    currentPath: ''
  });

  const manifestCsv = buildAttachmentManifestCsv(manifestRows);
  const entries = [
    { path: '00_สารบัญเอกสารแนบ.csv', data: textEncoder.encode(manifestCsv) },
    ...fileEntries
  ];

  const blob = buildZipBlob(entries, now);
  const dateStamp = getBangkokDateStamp(now);

  return {
    blob,
    fileName: `LMS_attachments_backup_${dateStamp}.zip`,
    totalFiles: total,
    succeededFiles: fileEntries.length,
    failedFiles: failedItems.length,
    totalBytes: downloadedBytes,
    failedItems
  };
};
