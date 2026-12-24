const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const loadModule = async () =>
  import(pathToFileURL(path.resolve(__dirname, '../src/lib/supabaseUsageUtils.js')).href);

test('formatBytesReadable formats bytes, KB, MB, and GB cleanly', async () => {
  const { formatBytesReadable, SUPABASE_FREE_DB_QUOTA_BYTES, SUPABASE_FREE_STORAGE_QUOTA_BYTES } = await loadModule();
  assert.equal(formatBytesReadable(0), '0 B');
  assert.equal(formatBytesReadable(-50), '0 B');
  assert.equal(formatBytesReadable(512), '512 B');
  assert.equal(formatBytesReadable(1536), '1.5 KB');
  assert.equal(formatBytesReadable(16534675), '15.77 MB');
  assert.equal(formatBytesReadable(SUPABASE_FREE_DB_QUOTA_BYTES), '500 MB');
  assert.equal(formatBytesReadable(SUPABASE_FREE_STORAGE_QUOTA_BYTES), '1 GB');
});

test('computeQuotaUsage classifies good, warning, critical, and overage accurately', async () => {
  const { computeQuotaUsage } = await loadModule();
  const quota = 500 * 1024 * 1024;

  const good = computeQuotaUsage(16534675, quota);
  assert.equal(good.tone, 'good');
  assert.equal(good.overageBytes, 0);
  assert.equal(good.remainingBytes, quota - 16534675);
  assert.equal(good.percentLabel, '3.15%');

  const warn = computeQuotaUsage(quota * 0.75, quota);
  assert.equal(warn.tone, 'warning');
  assert.equal(warn.percentLabel, '75%');

  const crit = computeQuotaUsage(quota * 0.92, quota);
  assert.equal(crit.tone, 'critical');
  assert.equal(crit.percentLabel, '92%');

  const over = computeQuotaUsage(quota * 1.1, quota);
  assert.equal(over.tone, 'critical');
  assert.equal(over.percent, 100);
  assert.equal(over.remainingBytes, 0);
  assert.equal(over.overageBytes, Math.round(quota * 0.1));
  assert.equal(over.percentLabel, '110%');
});

test('buildSupabaseUsageViewModel normalizes RPC payload and bucket breakdown', async () => {
  const { buildSupabaseUsageViewModel } = await loadModule();
  const vm = buildSupabaseUsageViewModel({
    db_bytes: '16534675',
    storage_bytes: '429779730',
    storage_files: 283,
    attachments_bytes: '424908887',
    attachments_files: 206,
    avatars_bytes: '4870843',
    avatars_files: 77,
    measured_at: '2026-12-24T14:40:00Z'
  });

  assert.equal(vm.planName, 'Free Plan');
  assert.equal(vm.database.tone, 'good');
  assert.equal(vm.storage.tone, 'good');
  assert.equal(vm.storage.fileCount, 283);
  assert.equal(vm.attachments.files, 206);
  assert.equal(vm.avatars.files, 77);
  assert.equal(vm.measuredAt, '2026-12-24T14:40:00Z');
});
