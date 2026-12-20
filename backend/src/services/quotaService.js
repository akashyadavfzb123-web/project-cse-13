import { SYSTEM } from '../config/system.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { formatBytes } from '../lib/format.js';

// Used storage is the sum of every stored version of every file in the tenant.
// The tenants.storage_used_bytes column is kept in sync with this value.
export async function getUsage(tenantId) {
  const { data: versions, error } = await supabaseAdmin
    .from('file_versions')
    .select('size_bytes')
    .eq('tenant_id', tenantId);
  if (error) throw internalError();

  const usedBytes = (versions || []).reduce(
    (sum, row) => sum + Number(row.size_bytes || 0),
    0,
  );

  const { count: filesCount, error: filesError } = await supabaseAdmin
    .from('files')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId);
  if (filesError) throw internalError();

  const { error: syncError } = await supabaseAdmin
    .from('tenants')
    .update({ storage_used_bytes: usedBytes })
    .eq('id', tenantId);
  if (syncError) throw internalError();

  const limitBytes = SYSTEM.storageQuotaBytes;
  return {
    tenantId,
    limitBytes,
    usedBytes,
    remainingBytes: Math.max(limitBytes - usedBytes, 0),
    percentUsed:
      Math.min(100, Math.round((usedBytes / limitBytes) * 10000) / 100),
    filesCount: filesCount ?? 0,
    versionsCount: (versions || []).length,
  };
}

// Storage breakdown for the usage chart. Counts every stored version, using
// the same rule as getUsage. Stored objects shared by SHA-256 dedup still
// count once per version row, matching how quota is calculated.
export async function getUsageBreakdown(tenantId) {
  const [versionsRes, filesRes] = await Promise.all([
    supabaseAdmin
      .from('file_versions')
      .select('file_id, ext, size_bytes')
      .eq('tenant_id', tenantId),
    supabaseAdmin.from('files').select('id, name, ext').eq('tenant_id', tenantId),
  ]);
  if (versionsRes.error || filesRes.error) throw internalError();

  const byType = new Map(
    SYSTEM.allowedExtensions.map((ext) => [ext, { ext, bytes: 0, versions: 0 }]),
  );
  const fileMap = new Map((filesRes.data || []).map((f) => [f.id, f]));
  const byFile = new Map();
  let totalBytes = 0;

  for (const v of versionsRes.data || []) {
    const bytes = Number(v.size_bytes || 0);
    totalBytes += bytes;

    const typeRow = byType.get(v.ext) || { ext: v.ext, bytes: 0, versions: 0 };
    typeRow.bytes += bytes;
    typeRow.versions += 1;
    byType.set(v.ext, typeRow);

    const fileRow = fileMap.get(v.file_id);
    const fileEntry = byFile.get(v.file_id) || {
      file_id: v.file_id,
      name: fileRow?.name || 'Deleted file',
      ext: fileRow?.ext || v.ext,
      bytes: 0,
      versions: 0,
    };
    fileEntry.bytes += bytes;
    fileEntry.versions += 1;
    byFile.set(v.file_id, fileEntry);
  }

  const topFiles = [...byFile.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 5);

  return { totalBytes, byType: [...byType.values()], topFiles };
}

// Throw 413 with exact sizes when the upload does not fit in the quota.
// freedBytes is storage that this upload will free (pruned old versions).
export async function assertUploadFits(tenantId, requestedBytes, freedBytes = 0) {
  const usage = await getUsage(tenantId);
  const projected = usage.usedBytes + requestedBytes - freedBytes;

  if (projected > usage.limitBytes) {
    const message =
      `Upload of ${formatBytes(requestedBytes)} exceeds the storage quota. ` +
      `Used ${formatBytes(usage.usedBytes)} of ${formatBytes(usage.limitBytes)}, ` +
      `remaining ${formatBytes(usage.remainingBytes)}.`;
    throw new HttpError(413, 'QUOTA_EXCEEDED', message, {
      limit_bytes: usage.limitBytes,
      used_bytes: usage.usedBytes,
      remaining_bytes: usage.remainingBytes,
      requested_bytes: requestedBytes,
    });
  }

  return usage;
}
