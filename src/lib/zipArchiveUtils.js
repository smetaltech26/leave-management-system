const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const textEncoder = new TextEncoder();

export const crc32 = (bytes) => {
  let crc = 0xffffffff;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i++) {
    crc = CRC32_TABLE[(crc ^ view[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const getBangkokDosDateTime = (now = new Date()) => {
  const dateObj = now instanceof Date ? now : new Date(now);
  const shifted = Number.isFinite(dateObj.getTime())
    ? new Date(dateObj.getTime() + 7 * 60 * 60 * 1000)
    : new Date(Date.now() + 7 * 60 * 60 * 1000);
  const year = Math.max(1980, Math.min(2107, shifted.getUTCFullYear()));
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = Math.floor(shifted.getUTCSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
};

/**
 * ทำความสะอาด path ของไฟล์ภายใน ZIP ให้ปลอดภัยและเปิดบน Windows/macOS ได้ปกติ
 */
export const sanitizeZipEntryPath = (rawPath) => {
  const normalized = String(rawPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) =>
      // eslint-disable-next-line no-control-regex
      seg.replace(/[\x00-\x1f<>:"|?*]/g, '_').replace(/\.+$/g, '') || '_'
    );
  return segments.join('/') || 'file';
};

/**
 * ป้องกันชื่อไฟล์ซ้ำภายใน ZIP โดยเติม _2, _3 ก่อนนามสกุลไฟล์
 */
export const deduplicateZipPath = (entryPath, usedSet) => {
  const clean = sanitizeZipEntryPath(entryPath);
  const key = clean.toLowerCase();
  if (!usedSet.has(key)) {
    usedSet.add(key);
    return clean;
  }

  const slashIdx = clean.lastIndexOf('/');
  const dir = slashIdx >= 0 ? clean.slice(0, slashIdx + 1) : '';
  const fileName = slashIdx >= 0 ? clean.slice(slashIdx + 1) : clean;
  const dotIdx = fileName.lastIndexOf('.');
  const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : '';

  for (let n = 2; ; n++) {
    const candidate = `${dir}${base}_${n}${ext}`;
    const candidateKey = candidate.toLowerCase();
    if (!usedSet.has(candidateKey)) {
      usedSet.add(candidateKey);
      return candidate;
    }
  }
};

/**
 * สร้างไฟล์ .zip ด้วยวิธี PKZIP STORE (method 0) + CRC-32 + UTF-8 flag (0x0800)
 * เหมาะกับไฟล์รูป/วิดีโอ/PDF ที่ถูกบีบอัดมาแล้ว และส่งต่อ Blob parts โดยไม่ก๊อปปี้ไฟล์ซ้ำใน RAM
 */
export const buildZipBlob = (entries = [], now = new Date()) => {
  const { dosTime, dosDate } = getBangkokDosDateTime(now);
  const blobParts = [];
  const centralDirParts = [];
  let offset = 0;
  let centralDirSize = 0;
  let validCount = 0;

  for (const entry of entries || []) {
    if (!entry?.path) continue;
    const fileData = entry.data instanceof Uint8Array
      ? entry.data
      : new Uint8Array(entry.data || 0);
    const nameBytes = textEncoder.encode(sanitizeZipEntryPath(entry.path));
    const checksum = crc32(fileData);
    const size = fileData.byteLength;

    // Local File Header (30 bytes + filename)
    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true);         // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
    lv.setUint16(8, 0, true);          // Compression method: STORE (0)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);      // Compressed size
    lv.setUint32(22, size, true);      // Uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);         // Extra field length
    new Uint8Array(localHeader, 30).set(nameBytes);

    blobParts.push(localHeader);
    if (size > 0) blobParts.push(fileData);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true);         // Version made by
    cv.setUint16(6, 20, true);         // Version needed to extract
    cv.setUint16(8, 0x0800, true);     // UTF-8 filename flag
    cv.setUint16(10, 0, true);         // Compression method: STORE (0)
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);      // Compressed size
    cv.setUint32(24, size, true);      // Uncompressed size
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);         // Extra field length
    cv.setUint16(32, 0, true);         // File comment length
    cv.setUint16(34, 0, true);         // Disk number start
    cv.setUint16(36, 0, true);         // Internal file attributes
    cv.setUint32(38, 0, true);         // External file attributes
    cv.setUint32(42, offset, true);    // Relative offset of local header
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralDirParts.push(centralHeader);
    centralDirSize += centralHeader.byteLength;
    offset += localHeader.byteLength + size;
    validCount += 1;
  }

  // End of Central Directory Record (22 bytes)
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true);          // Disk number
  ev.setUint16(6, 0, true);          // Disk with central dir
  ev.setUint16(8, validCount, true); // Entries on this disk
  ev.setUint16(10, validCount, true);// Total entries
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);         // Comment length

  blobParts.push(...centralDirParts, eocd);
  return new Blob(blobParts, { type: 'application/zip' });
};

const escapeCsvCell = (value) => {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * สร้างสารบัญไฟล์ CSV (UTF-8 BOM) เพื่อให้เปิดใน Excel ภาษาไทยได้ไม่เพี้ยน
 */
export const buildAttachmentManifestCsv = (rows = []) => {
  const headers = [
    'ลำดับ',
    'โฟลเดอร์ใน ZIP',
    'เส้นทางใน Storage',
    'หมวดหมู่',
    'อ้างอิง',
    'พนักงาน',
    'ประเภท / วันที่',
    'ขนาด (Bytes)',
    'สถานะดาวน์โหลด'
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  (rows || []).forEach((row, idx) => {
    lines.push(
      [
        idx + 1,
        row.zipPath || '',
        row.storagePath || '',
        row.category || '',
        row.reference || '',
        row.employeeName || '',
        row.detail || '',
        row.sizeBytes ?? 0,
        row.status || ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  return `\uFEFF${lines.join('\r\n')}`;
};
