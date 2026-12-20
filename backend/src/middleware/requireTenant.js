import { HttpError, asyncHandler, internalError } from '../lib/httpError.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parseUuid } from '../lib/validation.js';

// Check that req.user is a member of the tenant in the request.
// The tenant ID from the client is only trusted after this check.
export function requireTenant({
  source = 'params',
  key = 'id',
  ownerOnly = false,
} = {}) {
  return asyncHandler(async (req, res, next) => {
    const raw =
      source === 'params'
        ? req.params[key]
        : source === 'query'
          ? req.query[key]
          : req.body?.[key];
    const tenantId = parseUuid(raw, 'tenant_id');

    const { data: member, error } = await supabaseAdmin
      .from('tenant_members')
      .select('role')
      .eq('tenant_id', tenantId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (error) throw internalError();

    if (!member) {
      throw new HttpError(
        403,
        'NOT_A_TENANT_MEMBER',
        'You do not have access to this organization.',
      );
    }

    if (ownerOnly && member.role !== 'owner') {
      throw new HttpError(
        403,
        'OWNER_ONLY',
        'Only the organization owner can do this.',
      );
    }

    req.tenantId = tenantId;
    req.tenantRole = member.role;
    next();
  });
}

// Load a file and check membership in its tenant. A file in another tenant
// returns 404 so the response does not reveal that the file exists.
export const requireFile = asyncHandler(async (req, res, next) => {
  const fileId = parseUuid(req.params.id, 'file id');

  const { data: file, error } = await supabaseAdmin
    .from('files')
    .select('*')
    .eq('id', fileId)
    .maybeSingle();

  if (error) throw internalError();
  if (!file) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found.');
  }

  const { data: member, error: memberError } = await supabaseAdmin
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', file.tenant_id)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (memberError) throw internalError();
  if (!member) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found.');
  }

  req.file = file;
  req.tenantId = file.tenant_id;
  req.tenantRole = member.role;
  next();
});
