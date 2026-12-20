import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError, internalError } from '../lib/httpError.js';
import { parseFullName } from '../lib/validation.js';

const PROFILE_COLUMNS = 'id, full_name, avatar_url, created_at, updated_at';

export async function getProfile(userId) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw internalError();
  if (!data) throw new HttpError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return data;
}

function parseAvatarUrl(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new HttpError(
      400,
      'INVALID_AVATAR_URL',
      'Avatar URL must be a valid http or https link.',
    );
  }
  const url = value.trim();
  if (url.length > 500) {
    throw new HttpError(
      400,
      'INVALID_AVATAR_URL',
      'Avatar URL must be a valid http or https link.',
    );
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error();
  } catch {
    throw new HttpError(
      400,
      'INVALID_AVATAR_URL',
      'Avatar URL must be a valid http or https link.',
    );
  }
  return url;
}

export async function updateProfile(userId, body) {
  const updates = {};
  if (body.full_name !== undefined) {
    updates.full_name = parseFullName(body.full_name);
  }
  if (body.avatar_url !== undefined) {
    updates.avatar_url = parseAvatarUrl(body.avatar_url);
  }
  if (Object.keys(updates).length === 0) {
    throw new HttpError(
      400,
      'INVALID_BODY',
      'Send full_name or avatar_url to update.',
    );
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .maybeSingle();
  if (error) throw internalError();
  if (!data) throw new HttpError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return data;
}
