import { supabaseAdmin } from '../lib/supabase.js';
import { internalError } from '../lib/httpError.js';

// Same list as the activity_logs.action check constraint in 001_schema.sql.
export const ACTIVITY_ACTIONS = Object.freeze([
  'file.upload',
  'file.download',
  'file.share',
  'file.restore',
  'file.delete',
  'member.join',
  'invite.create',
]);

// Append one audit row. A logging failure must not undo a finished action,
// so errors are reported to the server log and not thrown to the caller.
export async function logActivity({
  tenantId,
  userId = null,
  action,
  fileId = null,
  fileName = null,
  metadata = {},
}) {
  try {
    const { error } = await supabaseAdmin.from('activity_logs').insert({
      tenant_id: tenantId,
      user_id: userId,
      action,
      file_id: fileId,
      file_name: fileName,
      metadata,
    });
    if (error) {
      console.error('Activity log insert failed:', error.message);
    }
  } catch (err) {
    console.error('Activity log insert failed:', err?.message || err);
  }
}

const LOG_COLUMNS =
  'id, tenant_id, user_id, action, file_id, file_name, metadata, created_at';

export async function listActivity({ tenantId, action, limit = 50, offset = 0 }) {
  let query = supabaseAdmin
    .from('activity_logs')
    .select(LOG_COLUMNS, { count: 'exact' })
    .eq('tenant_id', tenantId);

  if (action) query = query.eq('action', action);

  const from = offset;
  const to = offset + limit - 1;
  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (error) throw internalError();

  const rows = data || [];
  const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  let profiles = [];
  if (userIds.length > 0) {
    const { data: profileRows, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name')
      .in('id', userIds);
    if (profileError) throw internalError();
    profiles = profileRows || [];
  }
  const names = new Map(profiles.map((p) => [p.id, p.full_name]));

  return {
    logs: rows.map((row) => ({
      ...row,
      metadata: row.metadata || {},
      user_name: row.user_id ? names.get(row.user_id) || null : null,
    })),
    total: count ?? rows.length,
    limit,
    offset,
  };
}
