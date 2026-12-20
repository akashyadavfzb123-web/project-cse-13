import { supabaseAdmin, supabaseForUser } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { mapRpcError } from '../lib/rpcError.js';
import { parseTenantName, parseInviteCode } from '../lib/validation.js';
import { removeObjects } from './storageService.js';

export async function createTenant({ accessToken, name }) {
  const cleanName = parseTenantName(name);
  const userClient = supabaseForUser(accessToken);
  const { data, error } = await userClient.rpc('create_tenant', {
    p_name: cleanName,
  });
  if (error) throw mapRpcError(error);
  return data;
}

export async function joinTenant({ accessToken, code }) {
  const cleanCode = parseInviteCode(code);
  const userClient = supabaseForUser(accessToken);
  const { data, error } = await userClient.rpc('join_tenant', {
    p_code: cleanCode,
  });
  if (error) throw mapRpcError(error);
  return data;
}

export async function listMyTenants(userId) {
  const { data: memberships, error } = await supabaseAdmin
    .from('tenant_members')
    .select('tenant_id, role, joined_at')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true });
  if (error) throw internalError();
  if (!memberships || memberships.length === 0) return [];

  const ids = memberships.map((m) => m.tenant_id);
  const { data: tenants, error: tenantsError } = await supabaseAdmin
    .from('tenants')
    .select('id, name, slug, owner_id, storage_used_bytes, created_at')
    .in('id', ids);
  if (tenantsError) throw internalError();

  const tenantMap = new Map((tenants || []).map((t) => [t.id, t]));
  return memberships
    .map((m) => {
      const tenant = tenantMap.get(m.tenant_id);
      return tenant ? { ...tenant, role: m.role } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getTenant(tenantId) {
  const { data, error } = await supabaseAdmin
    .from('tenants')
    .select('id, name, slug, owner_id, storage_used_bytes, created_at, updated_at')
    .eq('id', tenantId)
    .maybeSingle();
  if (error) throw internalError();
  if (!data) throw new HttpError(404, 'TENANT_NOT_FOUND', 'Organization not found.');
  return data;
}

export async function renameTenant(tenantId, name) {
  const cleanName = parseTenantName(name);
  const { data, error } = await supabaseAdmin
    .from('tenants')
    .update({ name: cleanName })
    .eq('id', tenantId)
    .select('id, name, slug, owner_id, storage_used_bytes, created_at, updated_at')
    .maybeSingle();
  if (error) throw internalError();
  if (!data) throw new HttpError(404, 'TENANT_NOT_FOUND', 'Organization not found.');
  return data;
}

// Delete the tenant, its rows and every stored object. Rows cascade from tenants.
export async function deleteTenant(tenantId) {
  const { data: versions, error } = await supabaseAdmin
    .from('file_versions')
    .select('storage_path')
    .eq('tenant_id', tenantId);
  if (error) throw internalError();

  // Dedup can make several versions point at one stored object.
  const paths = [...new Set((versions || []).map((v) => v.storage_path))];
  await removeObjects(paths);

  const { error: deleteError } = await supabaseAdmin
    .from('tenants')
    .delete()
    .eq('id', tenantId);
  if (deleteError) throw internalError();

  return { deleted_tenant_id: tenantId };
}
