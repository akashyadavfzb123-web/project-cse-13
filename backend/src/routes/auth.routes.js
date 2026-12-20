import { Router } from 'express';
import { env } from '../config/env.js';
import { supabaseAnon } from '../lib/supabase.js';
import { HttpError, asyncHandler } from '../lib/httpError.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  parseEmail,
  parsePassword,
  parseFullName,
  requireObjectBody,
} from '../lib/validation.js';

const router = Router();

// True when Supabase cannot be reached, for example because the env values
// are still dummy or wrong.
function isUnreachable(error) {
  const text = `${error?.message || ''} ${error?.code || ''}`;
  return /fetch failed|ENOTFOUND|ECONNREFUSED|Invalid URL|Failed to fetch|network/i.test(text);
}

const AUTH_UNAVAILABLE = () =>
  new HttpError(
    503,
    'AUTH_UNAVAILABLE',
    'The auth service is not reachable. Check SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in backend/.env, then restart the backend.',
  );

function sessionBody(session) {
  if (!session) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
    user: session.user
      ? { id: session.user.id, email: session.user.email }
      : null,
  };
}

// POST /api/auth/signup — create an account. The DB trigger creates the profile.
router.post(
  '/signup',
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password);
    const fullName = parseFullName(body.full_name);

    const { data, error } = await supabaseAnon.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });

    if (error || !data?.user) {
      if (isUnreachable(error)) throw AUTH_UNAVAILABLE();
      const text = String(error?.message || '');
      if (error?.status === 429 || /rate limit/i.test(text)) {
        throw new HttpError(
          429,
          'RATE_LIMITED',
          'Too many signup emails were sent. Wait a few minutes and try again, or turn off email confirmation in Supabase Auth settings.',
        );
      }
      if (/already registered|already exists/i.test(text)) {
        throw new HttpError(
          409,
          'EMAIL_TAKEN',
          'An account with this email already exists.',
        );
      }
      if (/password/i.test(text)) {
        throw new HttpError(
          400,
          'WEAK_PASSWORD',
          'Password must be 6 to 72 characters.',
        );
      }
      throw new HttpError(
        400,
        'SIGNUP_FAILED',
        'Could not create the account. Check your details and try again.',
      );
    }

    const session = sessionBody(data.session);
    res.status(201).json({
      user: { id: data.user.id, email: data.user.email },
      session,
      ...(session
        ? {}
        : { message: 'Check your email to confirm your account, then log in.' }),
    });
  }),
);

// POST /api/auth/login — email and password login.
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password);

    const { data, error } = await supabaseAnon.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.session || !data?.user) {
      if (isUnreachable(error)) throw AUTH_UNAVAILABLE();
      throw new HttpError(
        401,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect.',
      );
    }

    res.json({
      user: { id: data.user.id, email: data.user.email },
      session: sessionBody(data.session),
    });
  }),
);

// POST /api/auth/logout — end the current Supabase session.
router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const url = `${env.supabaseUrl.replace(/\/$/, '')}/auth/v1/logout`;
    try {
      await fetch(url, {
        method: 'POST',
        headers: {
          apikey: env.supabaseAnonKey,
          Authorization: `Bearer ${req.accessToken}`,
        },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // The client still drops its local session. Nothing more to do here.
    }
    res.json({ logged_out: true });
  }),
);

export default router;
