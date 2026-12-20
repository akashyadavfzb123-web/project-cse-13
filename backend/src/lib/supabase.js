import { createClient } from '@supabase/supabase-js';
import { env, assertEnv } from '../config/env.js';

assertEnv();

const baseOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

// Full access. Used only after the backend checks the user and tenant.
export const supabaseAdmin = createClient(
  env.supabaseUrl,
  env.supabaseServiceRoleKey,
  baseOptions,
);

// Public key. Used for login, signup and checking access tokens.
export const supabaseAnon = createClient(
  env.supabaseUrl,
  env.supabaseAnonKey,
  baseOptions,
);

// Client that acts as one user. RPCs such as create_tenant use auth.uid().
export function supabaseForUser(accessToken) {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    ...baseOptions,
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}
