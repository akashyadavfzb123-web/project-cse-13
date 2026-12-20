import crypto from 'node:crypto';
import { SYSTEM } from '../config/system.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { logActivity } from './activityService.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(length) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

export async function listMembers(tenantId) {
  const { data: members, error } = await supabaseAdmin
    .from('tenant_members')
    .select('user_id, role, joined_at')
    .eq('tenant_id', tenantId)
    .order('joined_at', { ascending: true });
  if (error) throw internalError();

  const ids = (members || []).map((m) => m.user_id);
  let profiles = [];
  if (ids.length > 0) {
    const { data, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, avatar_url')
      .in('id', ids);
    if (profileError) throw internalError();
    profiles = data || [];
  }

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  return (members || [])
    .map((m) => ({
      user_id: m.user_id,
      role: m.role,
      joined_at: m.joined_at,
      full_name: profileMap.get(m.user_id)?.full_name || '',
      avatar_url: profileMap.get(m.user_id)?.avatar_url || null,
    }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
      return a.full_name.localeCompare(b.full_name);
    });
}

export async function removeMember({ tenantId, targetUserId, actorId }) {
  if (targetUserId === actorId) {
    throw new HttpError(
      400,
      'CANNOT_REMOVE_OWNER',
      'The owner cannot remove themselves.',
    );
  }

  const { data: target, error } = await supabaseAdmin
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (error) throw internalError();
  if (!target) {
    throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Member not found.');
  }
  if (target.role === 'owner') {
    throw new HttpError(
      403,
      'CANNOT_REMOVE_OWNER',
      'The organization owner cannot be removed.',
    );
  }

  const { error: deleteError } = await supabaseAdmin
    .from('tenant_members')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('user_id', targetUserId);
  if (deleteError) throw internalError();

  return { removed_user_id: targetUserId };
}

export async function createInvite({ tenantId, userId }) {
  const expiresAt = new Date(
    Date.now() + SYSTEM.inviteCodeTtlDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateInviteCode(SYSTEM.inviteCodeLength);
    const { data, error } = await supabaseAdmin
      .from('invite_codes')
      .insert({
        tenant_id: tenantId,
        code,
        created_by: userId,
        expires_at: expiresAt,
        max_uses: SYSTEM.inviteCodeMaxUses,
      })
      .select('id, tenant_id, code, expires_at, max_uses, uses, revoked_at, created_at')
      .single();

    if (!error) {
      await logActivity({
        tenantId,
        userId,
        action: 'invite.create',
        metadata: { invite_id: data.id, expires_at: data.expires_at },
      });
      return data;
    }
    if (error.code !== '23505') throw internalError();
  }

  throw internalError('Could not generate a unique invite code. Please try again.');
}

export async function listInvites(tenantId) {
  const { data, error } = await supabaseAdmin
    .from('invite_codes')
    .select('id, tenant_id, code, created_by, expires_at, max_uses, uses, revoked_at, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  if (error) throw internalError();
  return data || [];
}

// Revoke a code. Revoking an already revoked code keeps the first time.
export async function revokeInvite({ tenantId, inviteId }) {
  const { data: updated, error } = await supabaseAdmin
    .from('invite_codes')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', inviteId)
    .eq('tenant_id', tenantId)
    .is('revoked_at', null)
    .select('id, revoked_at')
    .maybeSingle();
  if (error) throw internalError();
  if (updated) return updated;

  const { data: existing, error: existingError } = await supabaseAdmin
    .from('invite_codes')
    .select('id, revoked_at')
    .eq('id', inviteId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (existingError) throw internalError();
  if (!existing) {
    throw new HttpError(404, 'INVITE_NOT_FOUND', 'Invite code not found.');
  }
  return existing;
}
