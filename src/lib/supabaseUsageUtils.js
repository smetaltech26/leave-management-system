export const SUPABASE_FREE_DB_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB
export const SUPABASE_FREE_STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB (1,024 MB)

const KB = 1024;
const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;

const toSafeNonNegativeNumber = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
};

const formatCleanDecimal = (value, decimals = 2) => {
  const rounded = Number(value.toFixed(decimals));
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
};

/**
 * แปลงจำนวนไบต์ให้เป็นหน่วยอ่านง่าย (B / KB / MB / GB)
 */
export const formatBytesReadable = (bytes) => {
  const safe = toSafeNonNegativeNumber(bytes);
  if (safe === 0) return '0 B';
  if (safe >= GB) return `${formatCleanDecimal(safe / GB, 2)} GB`;
  if (safe >= MB) return `${formatCleanDecimal(safe / MB, 2)} MB`;
  if (safe >= KB) return `${formatCleanDecimal(safe / KB, 1)} KB`;
  return `${Math.round(safe)} B`;
};

/**
 * คำนวณยอดใช้ไป คงเหลือ เปอร์เซ็นต์ และระดับสีเตือนสำหรับโควต้าพื้นที่
 */
export const computeQuotaUsage = (usedBytes, quotaBytes) => {
  const safeUsed = toSafeNonNegativeNumber(usedBytes);
  const safeQuota = toSafeNonNegativeNumber(quotaBytes);
  const remainingBytes = Math.max(0, Math.round(safeQuota - safeUsed));
  const overageBytes = Math.max(0, Math.round(safeUsed - safeQuota));
  const percentRaw = safeQuota > 0 ? (safeUsed / safeQuota) * 100 : 0;
  const percent = Math.max(0, Math.min(100, percentRaw));
  const percentLabel = `${formatCleanDecimal(percentRaw, percentRaw >= 10 ? 1 : 2)}%`;

  let tone = 'good';
  if (percentRaw >= 90) tone = 'critical';
  else if (percentRaw >= 70) tone = 'warning';

  return {
    usedBytes: safeUsed,
    quotaBytes: safeQuota,
    remainingBytes,
    overageBytes,
    percent,
    percentRaw,
    percentLabel,
    tone
  };
};

/**
 * แปลงผลลัพธ์ดิบจาก RPC lms_get_supabase_usage() ให้พร้อมใช้งานบนหน้า Settings
 */
export const buildSupabaseUsageViewModel = (rawUsage = {}, options = {}) => {
  const dbQuotaBytes = options.dbQuotaBytes ?? SUPABASE_FREE_DB_QUOTA_BYTES;
  const storageQuotaBytes = options.storageQuotaBytes ?? SUPABASE_FREE_STORAGE_QUOTA_BYTES;

  const dbBytes = toSafeNonNegativeNumber(rawUsage?.db_bytes);
  const storageBytes = toSafeNonNegativeNumber(rawUsage?.storage_bytes);
  const storageFiles = Math.floor(toSafeNonNegativeNumber(rawUsage?.storage_files));
  const attachmentsBytes = toSafeNonNegativeNumber(rawUsage?.attachments_bytes);
  const attachmentsFiles = Math.floor(toSafeNonNegativeNumber(rawUsage?.attachments_files));
  const avatarsBytes = toSafeNonNegativeNumber(rawUsage?.avatars_bytes);
  const avatarsFiles = Math.floor(toSafeNonNegativeNumber(rawUsage?.avatars_files));

  return {
    planName: options.planName || 'Free Plan',
    database: computeQuotaUsage(dbBytes, dbQuotaBytes),
    storage: {
      ...computeQuotaUsage(storageBytes, storageQuotaBytes),
      fileCount: storageFiles
    },
    attachments: {
      bytes: attachmentsBytes,
      files: attachmentsFiles
    },
    avatars: {
      bytes: avatarsBytes,
      files: avatarsFiles
    },
    measuredAt: rawUsage?.measured_at || null
  };
};
