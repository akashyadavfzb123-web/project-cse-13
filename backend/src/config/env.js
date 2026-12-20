import dotenv from 'dotenv';

// Local .env values must win over stray shell variables such as PORT=0.
// On a host with no .env file, real environment variables stay in effect.
dotenv.config({ override: true });

function parseList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePort(value) {
  if (value === undefined || value === '') return 4000;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error('PORT must be a whole number from 1 to 65535.');
  }
  return n;
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePort(process.env.PORT),
  frontendUrls: parseList(process.env.FRONTEND_URL || 'http://localhost:5173'),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'campusdrive',
  // Health API values. Set ROLL_NO in backend/.env.
  rollNo: process.env.ROLL_NO || 'FILL_ROLL_NO_IN_ENV',
  commit: process.env.COMMIT || 'dev',
});

const REQUIRED = [
  ['SUPABASE_URL', 'supabaseUrl'],
  ['SUPABASE_ANON_KEY', 'supabaseAnonKey'],
  ['SUPABASE_SERVICE_ROLE_KEY', 'supabaseServiceRoleKey'],
];

export function getMissingEnv() {
  return REQUIRED.filter(([, key]) => !env[key]).map(([name]) => name);
}

export function assertEnv() {
  const missing = getMissingEnv();
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and fill them.`,
    );
  }
}
