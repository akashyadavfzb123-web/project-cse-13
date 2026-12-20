import crypto from 'node:crypto';
import { SYSTEM } from '../config/system.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { validateUpload } from '../lib/fileValidation.js';
import { getUsage, assertUploadFits } from './quotaService.js';
import {
  uploadObject,
  removeObjects,
  downloadObject,
} from './storageService.js';
import { logActivity } from './activityService.js';

const FILE_COLUMNS =
  'id, tenant_id, name, ext, mime_type, size_bytes, current_version_id, latest_sha256, uploaded_by, created_at, updated_at';

function storagePath(tenantId, fileId, versionId, ext) {
  return `${tenantId}/${fileId}/${versionId}.${ext}`;
}

const SORT_MAP = {
  recent: ['updated_at', false],
  oldest: ['updated_at', true],
  name: ['name', true],
  size: ['size_bytes', false],
};

function escapeLike(value) {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

// Add uploader names to file or version rows.
async function attachUploaders(rows) {
  const ids = [...new Set(rows.map((r) => r.uploaded_by).filter(Boolean))];
  if (ids.length === 0) return rows;

  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name')
    .in('id', ids);
  if (error) throw internalError();

  const names = new Map((profiles || []).map((p) => [p.id, p.full_name]));
  return rows.map((r) => ({
    ...r,
    uploaded_by_name: r.uploaded_by ? names.get(r.uploaded_by) || null : null,
  }));
}

// File names are unique per tenant, ignoring case. Look up in JS so names
// with % or _ are matched exactly.
async function findExistingFile(tenantId, name) {
  const { data, error } = await supabaseAdmin
    .from('files')
    .select(FILE_COLUMNS)
    .eq('tenant_id', tenantId);
  if (error) throw internalError();

  const lower = name.toLowerCase();
  return (data || []).find((row) => row.name.toLowerCase() === lower) || null;
}

export async function uploadFile({ tenantId, user, originalName, buffer }) {
  const meta = validateUpload({ originalName, buffer });
  const existing = await findExistingFile(tenantId, meta.name);

  let existingVersions = [];
  if (existing) {
    const { data, error } = await supabaseAdmin
      .from('file_versions')
      .select('id, version_no, storage_path, size_bytes')
      .eq('file_id', existing.id)
      .order('version_no', { ascending: false });
    if (error) throw internalError();
    existingVersions = data || [];
  }

  // Old versions that will be removed after the new version is added.
  const overflow = existing
    ? Math.max(0, existingVersions.length + 1 - SYSTEM.maxVersionsPerFile)
    : 0;
  const toPrune = existingVersions.slice(existingVersions.length - overflow);
  const freedBytes = toPrune.reduce(
    (sum, v) => sum + Number(v.size_bytes || 0),
    0,
  );

  // Rejects with 413 and exact sizes if the upload does not fit.
  await assertUploadFits(tenantId, meta.sizeBytes, freedBytes);

  const fileId = existing ? existing.id : crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const versionNo = (existingVersions[0]?.version_no ?? 0) + 1;
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  // SHA-256 dedup: if this tenant already stores the same content, point the
  // new version at that stored object instead of uploading a second copy.
  const { data: sameContent, error: sameContentError } = await supabaseAdmin
    .from('file_versions')
    .select('storage_path')
    .eq('tenant_id', tenantId)
    .eq('sha256', sha256)
    .limit(1)
    .maybeSingle();
  if (sameContentError) throw internalError();

  const deduplicated = Boolean(sameContent);
  const path = deduplicated
    ? sameContent.storage_path
    : storagePath(tenantId, fileId, versionId, meta.ext);

  if (!deduplicated) {
    await uploadObject(path, buffer, meta.mimeType);
  }

  try {
    if (!existing) {
      const { error } = await supabaseAdmin.from('files').insert({
        id: fileId,
        tenant_id: tenantId,
        name: meta.name,
        ext: meta.ext,
        mime_type: meta.mimeType,
        size_bytes: 0,
        latest_sha256: sha256,
        uploaded_by: user.id,
      });
      if (error) throw error;
    }

    const { error: versionError } = await supabaseAdmin
      .from('file_versions')
      .insert({
        id: versionId,
        file_id: fileId,
        tenant_id: tenantId,
        version_no: versionNo,
        ext: meta.ext,
        mime_type: meta.mimeType,
        storage_path: path,
        size_bytes: meta.sizeBytes,
        sha256,
        uploaded_by: user.id,
      });
    if (versionError) throw versionError;

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('files')
      .update({
        current_version_id: versionId,
        ext: meta.ext,
        mime_type: meta.mimeType,
        size_bytes: meta.sizeBytes,
        latest_sha256: sha256,
        uploaded_by: user.id,
      })
      .eq('id', fileId)
      .eq('tenant_id', tenantId)
      .select(FILE_COLUMNS)
      .single();
    if (updateError) throw updateError;

    // Delete versions older than the limit. Keep a stored object when the new
    // version or another surviving version still points at it (SHA-256 dedup).
    if (toPrune.length > 0) {
      const pruneIds = toPrune.map((v) => v.id);
      const prunePaths = [...new Set(toPrune.map((v) => v.storage_path))];
      const { data: samePathRows, error: usedError } = await supabaseAdmin
        .from('file_versions')
        .select('id, storage_path')
        .in('storage_path', prunePaths);
      if (usedError) throw usedError;

      const usedBySurvivor = new Set(
        (samePathRows || [])
          .filter((row) => !pruneIds.includes(row.id))
          .map((row) => row.storage_path),
      );
      const removePaths = prunePaths.filter((p) => !usedBySurvivor.has(p));
      if (removePaths.length > 0) await removeObjects(removePaths);

      const { error: pruneError } = await supabaseAdmin
        .from('file_versions')
        .delete()
        .in('id', pruneIds);
      if (pruneError) throw pruneError;
    }

    const usage = await getUsage(tenantId);
    const [withUploader] = await attachUploaders([updated]);

    await logActivity({
      tenantId,
      userId: user.id,
      action: 'file.upload',
      fileId,
      fileName: withUploader.name,
      metadata: {
        version_id: versionId,
        version_no: versionNo,
        is_new_version: Boolean(existing),
        size_bytes: meta.sizeBytes,
        pruned_versions: toPrune.length,
        deduplicated,
      },
    });

    return {
      file: withUploader,
      version: {
        id: versionId,
        file_id: fileId,
        tenant_id: tenantId,
        version_no: versionNo,
        ext: meta.ext,
        mime_type: meta.mimeType,
        size_bytes: meta.sizeBytes,
        sha256,
        uploaded_by: user.id,
        uploaded_by_name: withUploader.uploaded_by_name,
      },
      is_new_version: Boolean(existing),
      pruned_versions: toPrune.length,
      deduplicated,
      usage,
    };
  } catch (err) {
    // Undo what this upload added. These calls return errors, they do not throw.
    // A reused object belongs to other versions, so never remove it here.
    if (!deduplicated) await removeObjects([path]).catch(() => {});
    await supabaseAdmin.from('file_versions').delete().eq('id', versionId);
    if (!existing) {
      await supabaseAdmin.from('files').delete().eq('id', fileId);
    }
    if (err instanceof HttpError) throw err;
    if (err?.code === '23505') {
      throw new HttpError(
        409,
        'FILE_NAME_CONFLICT',
        'A file with this name was changed at the same time. Please try again.',
      );
    }
    throw internalError('Could not save the file. Please try again.');
  }
}

export async function listFiles({
  tenantId,
  search,
  type,
  sort = 'recent',
  limit,
}) {
  let query = supabaseAdmin
    .from('files')
    .select(FILE_COLUMNS)
    .eq('tenant_id', tenantId);

  if (typeof search === 'string' && search.trim() !== '') {
    const term = escapeLike(search.trim().slice(0, 100));
    query = query.ilike('name', `%${term}%`);
  }

  if (typeof type === 'string' && type.trim() !== '') {
    const ext = type.trim().toLowerCase();
    if (!SYSTEM.allowedExtensions.includes(ext)) {
      throw new HttpError(
        400,
        'INVALID_FILTER',
        `File type filter must be one of: ${SYSTEM.allowedExtensions.join(', ')}.`,
      );
    }
    query = query.eq('ext', ext);
  }

  const cleanSort = sort === undefined || sort === '' ? 'recent' : sort;
  const sortEntry =
    typeof cleanSort === 'string' && Object.hasOwn(SORT_MAP, cleanSort)
      ? SORT_MAP[cleanSort]
      : null;
  if (!sortEntry) {
    throw new HttpError(
      400,
      'INVALID_SORT',
      `sort must be one of: ${Object.keys(SORT_MAP).join(', ')}.`,
    );
  }
  const [column, ascending] = sortEntry;
  query = query.order(column, { ascending });

  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) throw internalError();

  return attachUploaders(data || []);
}

// Add the uploader name to a file row loaded by requireFile.
export async function getFileDetails(fileRow) {
  if (!fileRow) return null;
  const [row] = await attachUploaders([fileRow]);
  return row;
}

export async function listVersions(file) {
  const { data, error } = await supabaseAdmin
    .from('file_versions')
    .select(
      'id, file_id, version_no, ext, mime_type, size_bytes, sha256, uploaded_by, created_at',
    )
    .eq('file_id', file.id)
    .order('version_no', { ascending: false });
  if (error) throw internalError();

  const rows = await attachUploaders(data || []);
  return rows.map((row) => ({
    ...row,
    is_current: row.id === file.current_version_id,
  }));
}

export async function downloadFile(file, user) {
  if (!file.current_version_id) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File has no stored version.');
  }

  const { data: version, error } = await supabaseAdmin
    .from('file_versions')
    .select('id, storage_path, mime_type, size_bytes')
    .eq('id', file.current_version_id)
    .eq('file_id', file.id)
    .eq('tenant_id', file.tenant_id)
    .maybeSingle();

  if (error) throw internalError();
  if (!version) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File has no stored version.');
  }

  const buffer = await downloadObject(version.storage_path);

  await logActivity({
    tenantId: file.tenant_id,
    userId: user?.id || null,
    action: 'file.download',
    fileId: file.id,
    fileName: file.name,
    metadata: { version_id: version.id },
  });

  return {
    buffer,
    fileName: file.name,
    mimeType: version.mime_type,
  };
}

// Make an older version current again. Quota does not change because every
// stored version already counts toward usage. Share links keep their version.
export async function restoreVersion({ file, versionId, user }) {
  const { data: version, error } = await supabaseAdmin
    .from('file_versions')
    .select('id, file_id, tenant_id, version_no, ext, mime_type, size_bytes, sha256')
    .eq('id', versionId)
    .eq('file_id', file.id)
    .eq('tenant_id', file.tenant_id)
    .maybeSingle();
  if (error) throw internalError();
  if (!version) {
    throw new HttpError(404, 'VERSION_NOT_FOUND', 'Version not found for this file.');
  }
  if (file.current_version_id === version.id) {
    throw new HttpError(
      409,
      'VERSION_ALREADY_CURRENT',
      'This version is already the current version.',
    );
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('files')
    .update({
      current_version_id: version.id,
      ext: version.ext,
      mime_type: version.mime_type,
      size_bytes: version.size_bytes,
      latest_sha256: version.sha256,
    })
    .eq('id', file.id)
    .eq('tenant_id', file.tenant_id)
    .select(FILE_COLUMNS)
    .single();
  if (updateError) throw internalError();

  const [withUploader] = await attachUploaders([updated]);

  await logActivity({
    tenantId: file.tenant_id,
    userId: user.id,
    action: 'file.restore',
    fileId: file.id,
    fileName: file.name,
    metadata: {
      version_id: version.id,
      version_no: version.version_no,
      previous_version_id: file.current_version_id,
    },
  });

  const usage = await getUsage(file.tenant_id);
  return {
    file: withUploader,
    version: {
      id: version.id,
      file_id: version.file_id,
      version_no: version.version_no,
      ext: version.ext,
      mime_type: version.mime_type,
      size_bytes: version.size_bytes,
      sha256: version.sha256,
      is_current: true,
    },
    usage,
  };
}

export async function deleteFile(file, user) {
  const { data: versions, error } = await supabaseAdmin
    .from('file_versions')
    .select('storage_path')
    .eq('file_id', file.id)
    .eq('tenant_id', file.tenant_id);
  if (error) throw internalError();

  // Remove stored objects that no other file still uses, then the database
  // rows. Versions can share a stored object through SHA-256 dedup.
  const paths = [...new Set((versions || []).map((v) => v.storage_path))];
  if (paths.length > 0) {
    const { data: sharedRows, error: sharedError } = await supabaseAdmin
      .from('file_versions')
      .select('storage_path')
      .in('storage_path', paths)
      .neq('file_id', file.id);
    if (sharedError) throw internalError();
    const usedElsewhere = new Set((sharedRows || []).map((r) => r.storage_path));
    const removePaths = paths.filter((p) => !usedElsewhere.has(p));
    if (removePaths.length > 0) await removeObjects(removePaths);
  }

  const { error: deleteError } = await supabaseAdmin
    .from('files')
    .delete()
    .eq('id', file.id)
    .eq('tenant_id', file.tenant_id);
  if (deleteError) throw internalError();

  await logActivity({
    tenantId: file.tenant_id,
    userId: user?.id || null,
    action: 'file.delete',
    fileId: null,
    fileName: file.name,
    metadata: {
      file_id: file.id,
      deleted_versions: (versions || []).length,
    },
  });

  const usage = await getUsage(file.tenant_id);
  return { deleted_file_id: file.id, deleted_name: file.name, usage };
}
