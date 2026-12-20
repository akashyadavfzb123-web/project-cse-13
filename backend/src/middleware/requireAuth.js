import { HttpError, asyncHandler } from '../lib/httpError.js';
import { supabaseAnon } from '../lib/supabase.js';

// Check the Supabase access token in "Authorization: Bearer <token>".
export const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(
      401,
      'UNAUTHENTICATED',
      'You must log in to use this resource.',
    );
  }

  const { data, error } = await supabaseAnon.auth.getUser(token);
  if (error || !data?.user) {
    throw new HttpError(
      401,
      'INVALID_TOKEN',
      'Your session is invalid or expired. Please log in again.',
    );
  }

  req.user = { id: data.user.id, email: data.user.email };
  req.accessToken = token;
  next();
});
