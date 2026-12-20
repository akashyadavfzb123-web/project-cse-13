import crypto from 'node:crypto';
import { SYSTEM } from '../config/system.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { downloadObject } from './storageService.js';
import { logActivity } from './activityService.js';

const SHARE_COLUMNS =
  'id, token, tenant_id, file_id, version_id, created_by, expires_at, revoked_at, created_at';

// 32 random bytes as base64url is 43 characters, matching the check in 001_schema.sql.
function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function shareStatus(share, now = Date.now()) {
  if (share.revoked_at) return 'revoked';
  if (new Date(share.expires_at).getTime() <= now) return 'expired';
  return 'active';
}

export async function createShare({ file, user }) {
  if (!file.current_version_id) {
    throw new HttpError(409, 'NO_CURRENT_VERSION', 'This file has no stored version to share.');
  }

  const expiresAt = new Date(Date.now() + SYSTEM.shareLinkExpiryMs).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = generateToken();
    const { data, error } = await supabaseAdmin
      .from('share_links')
      .insert({
        token,
        tenant_id: file.tenant_id,
        file_id: file.id,
        version_id: file.current_version_id,
        created_by: user.id,
        expires_at: expiresAt,
      })
      .select(SHARE_COLUMNS)
      .single();

    if (!error) {
      await logActivity({
        tenantId: file.tenant_id,
        userId: user.id,
        action: 'file.share',
        fileId: file.id,
        fileName: file.name,
        metadata: { share_id: data.id, expires_at: data.expires_at },
      });
      return { ...data, file_name: file.name, status: 'active' };
    }
    if (error.code !== '23505') throw internalError();
  }

  throw internalError('Could not create a share link. Please try again.');
}

export async function listShares({ tenantId }) {
  const { data, error } = await supabaseAdmin
    .from('share_links')
    .select(SHARE_COLUMNS)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  if (error) throw internalError();

  const shares = data || [];
  if (shares.length === 0) return [];

  const fileIds = [...new Set(shares.map((s) => s.file_id).filter(Boolean))];
  const userIds = [...new Set(shares.map((s) => s.created_by).filter(Boolean))];

  const [filesRes, profilesRes] = await Promise.all([
    fileIds.length > 0
      ? supabaseAdmin.from('files').select('id, name').in('id', fileIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length > 0
      ? supabaseAdmin.from('profiles').select('id, full_name').in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (filesRes.error || profilesRes.error) throw internalError();

  const fileNames = new Map((filesRes.data || []).map((f) => [f.id, f.name]));
  const userNames = new Map((profilesRes.data || []).map((p) => [p.id, p.full_name]));

  const now = Date.now();
  return shares.map((share) => ({
    ...share,
    file_name: fileNames.get(share.file_id) || 'Deleted file',
    created_by_name: share.created_by ? userNames.get(share.created_by) || null : null,
    status: shareStatus(share, now),
  }));
}

// Revoke a share. The caller must be a member of the share's tenant. A share
// from another tenant returns 404 so its existence is not revealed.
export async function revokeShare({ shareId, userId }) {
  const { data: share, error } = await supabaseAdmin
    .from('share_links')
    .select(SHARE_COLUMNS)
    .eq('id', shareId)
    .maybeSingle();
  if (error) throw internalError();
  if (!share) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share link not found.');
  }

  const { data: member, error: memberError } = await supabaseAdmin
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', share.tenant_id)
    .eq('user_id', userId)
    .maybeSingle();
  if (memberError) throw internalError();
  if (!member) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share link not found.');
  }

  if (share.revoked_at) {
    return { ...share, status: 'revoked' };
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('share_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', share.id)
    .eq('tenant_id', share.tenant_id)
    .select(SHARE_COLUMNS)
    .single();
  if (updateError) throw internalError();

  return { ...updated, status: 'revoked' };
}

// Public share download. Order of checks: valid token (404), revoked (403),
// expired (410), then download the stored version.
export async function resolveShare(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'This share link is not valid.');
  }

  const { data: share, error } = await supabaseAdmin
    .from('share_links')
    .select(SHARE_COLUMNS)
    .eq('token', token)
    .maybeSingle();
  if (error) throw internalError();
  if (!share) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'This share link is not valid.');
  }

  if (share.revoked_at) {
    throw new HttpError(403, 'SHARE_REVOKED', 'This share link was revoked.');
  }
  if (new Date(share.expires_at).getTime() <= Date.now()) {
    throw new HttpError(410, 'SHARE_EXPIRED', 'This share link has expired.');
  }

  const { data: file, error: fileError } = await supabaseAdmin
    .from('files')
    .select('id, tenant_id, name')
    .eq('id', share.file_id)
    .eq('tenant_id', share.tenant_id)
    .maybeSingle();
  if (fileError) throw internalError();
  if (!file) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'The shared file is no longer available.');
  }

  const { data: version, error: versionError } = await supabaseAdmin
    .from('file_versions')
    .select('id, storage_path, mime_type, size_bytes')
    .eq('id', share.version_id)
    .eq('file_id', share.file_id)
    .eq('tenant_id', share.tenant_id)
    .maybeSingle();
  if (versionError) throw internalError();
  if (!version) {
    throw new HttpError(404, 'SHARE_NOT_FOUND', 'The shared file is no longer available.');
  }

  const buffer = await downloadObject(version.storage_path);

  await logActivity({
    tenantId: share.tenant_id,
    userId: null,
    action: 'file.download',
    fileId: file.id,
    fileName: file.name,
    metadata: { via: 'share_link', share_id: share.id },
  });

  return {
    buffer,
    fileName: file.name,
    mimeType: version.mime_type,
  };
}
