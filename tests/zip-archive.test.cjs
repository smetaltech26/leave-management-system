const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { transformSync } = require('esbuild');

const loadEsm = (relPath) =>
  import(pathToFileURL(path.resolve(__dirname, '..', relPath)).href);

const loadAttachmentBackup = () => {
  const zipMod = transformSync(
    fs.readFileSync(path.resolve(__dirname, '../src/lib/zipArchiveUtils.js'), 'utf8'),
    { format: 'cjs' }
  );
  const zipModule = { exports: {} };
  vm.runInNewContext(zipMod.code, {
    module: zipModule,
    exports: zipModule.exports,
    Blob,
    TextEncoder,
    Uint8Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    Date,
    Math,
    Set,
    String
  });

  const backupMod = transformSync(
    fs.readFileSync(path.resolve(__dirname, '../src/lib/attachmentBackup.js'), 'utf8'),
    { format: 'cjs' }
  );
  const backupModule = { exports: {} };
  vm.runInNewContext(backupMod.code, {
    module: backupModule,
    exports: backupModule.exports,
    require: (name) => {
      if (name === './zipArchiveUtils') return zipModule.exports;
      if (name === '../services/supabaseApi') return {};
      throw new Error(`Unexpected import: ${name}`);
    },
    Blob,
    TextEncoder,
    Uint8Array,
    ArrayBuffer,
    Date,
    Map,
    Set,
    Promise,
    Error,
    Number,
    Math,
    Intl
  });
  return backupModule.exports;
};

test('sanitizeZipEntryPath and deduplicateZipPath guard traversal, illegal chars, and collisions', async () => {
  const { sanitizeZipEntryPath, deduplicateZipPath } = await loadEsm('src/lib/zipArchiveUtils.js');

  assert.equal(sanitizeZipEntryPath('/LEV-001/../bad:name?.png'), 'LEV-001/bad_name_.png');
  assert.equal(sanitizeZipEntryPath('folder\\ใบรับรองแพทย์.pdf.'), 'folder/ใบรับรองแพทย์.pdf');

  const used = new Set();
  assert.equal(deduplicateZipPath('LEV-001/a.png', used), 'LEV-001/a.png');
  assert.equal(deduplicateZipPath('LEV-001/a.png', used), 'LEV-001/a_2.png');
  assert.equal(deduplicateZipPath('LEV-001/A.png', used), 'LEV-001/A_3.png');
});

test('buildAttachmentManifestCsv emits UTF-8 BOM and safely escapes commas, quotes, and formulas', async () => {
  const { buildAttachmentManifestCsv } = await loadEsm('src/lib/zipArchiveUtils.js');
  const csv = buildAttachmentManifestCsv([
    {
      zipPath: '01_เอกสาร/LEV-001/a.png',
      storagePath: 'LEV-001/a.png',
      category: 'เอกสารแนบใบลา',
      reference: 'LEV-001',
      employeeName: 'สมชาย, "ต้น"',
      detail: '=SUM(A1:A2)',
      sizeBytes: 1234,
      status: 'สำเร็จ'
    }
  ]);

  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"สมชาย, ""ต้น"""'));
  assert.ok(csv.includes("'=SUM(A1:A2)"));
});

test('buildZipBlob produces a valid PKZIP archive extractable on Windows with Thai filenames', async () => {
  const { buildZipBlob } = await loadEsm('src/lib/zipArchiveUtils.js');
  const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 255]);
  const thaiText = 'ทดสอบสารบัญภาษาไทย,สำเร็จ';
  const blob = buildZipBlob(
    [
      { path: '00_สารบัญเอกสารแนบ.csv', data: new TextEncoder().encode(thaiText) },
      { path: '01_เอกสารที่ผูกกับใบลา-ใบเตือน/LEV-0001/ไฟล์รูป.png', data: sampleBytes }
    ],
    new Date('2026-12-25T07:30:00Z')
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-zip-test-'));
  try {
    const zipPath = path.join(tmpDir, 'backup.zip');
    const outDir = path.join(tmpDir, 'extracted');
    fs.writeFileSync(zipPath, Buffer.from(await blob.arrayBuffer()));

    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replace(/'/g, "''")}', '${outDir.replace(/'/g, "''")}')`
        ],
        { stdio: 'pipe' }
      );
      const extractedCsv = fs.readFileSync(path.join(outDir, '00_สารบัญเอกสารแนบ.csv'), 'utf8');
      assert.equal(extractedCsv, thaiText);
      const extractedPng = fs.readFileSync(
        path.join(outDir, '01_เอกสารที่ผูกกับใบลา-ใบเตือน', 'LEV-0001', 'ไฟล์รูป.png')
      );
      assert.deepEqual(Array.from(extractedPng), Array.from(sampleBytes));
    } else {
      assert.ok(fs.statSync(zipPath).size > 100);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('downloadAllAttachmentsAsZip separates folders, retries transient errors, reports progress, and supports abort', async () => {
  const { downloadAllAttachmentsAsZip } = loadAttachmentBackup();
  const attempts = new Map();
  const progressEvents = [];

  const mockApi = {
    extractAttachmentStoragePath: (url) => {
      const idx = String(url || '').indexOf('/attachments/');
      return idx >= 0 ? url.slice(idx + '/attachments/'.length) : '';
    },
    fetchAttachmentBackupContext: async () => ({
      allPaths: ['LEV-001/ok.png', 'OLD-001/retry.jpg', 'OLD-002/missing.pdf'],
      retainedSet: new Set(['LEV-001/ok.png']),
      disciplineRows: []
    }),
    downloadAttachmentFileBlob: async (storagePath) => {
      const count = (attempts.get(storagePath) || 0) + 1;
      attempts.set(storagePath, count);
      if (storagePath === 'OLD-001/retry.jpg' && count === 1) {
        throw new Error('temporary network hiccup');
      }
      if (storagePath === 'OLD-002/missing.pdf') {
        throw new Error('not found');
      }
      return new Blob([new Uint8Array([10, 20, 30])]);
    }
  };

  const result = await downloadAllAttachmentsAsZip({
    requests: [
      {
        id: 'LEV-001',
        user_id: 'U1',
        leave_type: 'ลาป่วยมีใบรับรองแพทย์',
        date_start: '2026-12-01',
        attachments: [{ file_url: 'https://example.supabase.co/storage/v1/object/public/attachments/LEV-001/ok.png' }]
      }
    ],
    users: [{ id: 'U1', fullname: 'สมชาย ใจดี' }],
    onProgress: (p) => progressEvents.push(p),
    now: new Date('2026-12-25T07:30:00Z'),
    concurrency: 2,
    apiClient: mockApi
  });

  assert.equal(result.fileName, 'LMS_attachments_backup_2026-12-25.zip');
  assert.equal(result.totalFiles, 3);
  assert.equal(result.succeededFiles, 2);
  assert.equal(result.failedFiles, 1);
  assert.equal(attempts.get('OLD-001/retry.jpg'), 2);
  assert.equal(result.failedItems[0].path, 'OLD-002/missing.pdf');
  assert.ok(progressEvents.some((e) => e.stage === 'downloading' && e.completed === 3));
  assert.ok(progressEvents.some((e) => e.stage === 'zipping'));
  assert.ok(result.blob.size > 0);

  // Abort test
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    () => downloadAllAttachmentsAsZip({ signal: ac.signal, apiClient: mockApi }),
    (err) => err?.name === 'AbortError'
  );
});
