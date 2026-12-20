import { supabase } from './supabase.js';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message || 'Something went wrong.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details || {};
  }
}

async function getToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

async function parseError(res) {
  let body = null;
  try {
    body = await res.json();
  } catch {
    // Not JSON. Use a generic message below.
  }
  const message =
    body?.message ||
    (res.status === 401
      ? 'Please log in again.'
      : res.status === 403
        ? 'You do not have access to do this.'
        : res.status === 404
          ? 'Not found.'
          : 'Something went wrong on the server. Please try again.');
  return new ApiError(res.status, body?.error || 'REQUEST_FAILED', message, body);
}

async function request(path, { method = 'GET', body, auth = true, headers = {}, responseType = 'json' } = {}) {
  const finalHeaders = { ...headers };
  if (auth) {
    const token = await getToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }
  let payload;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      body: payload,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the server. Check your internet connection and that the backend is running.',
    );
  }

  if (!res.ok) throw await parseError(res);
  if (responseType === 'blob') return res;
  if (res.status === 204) return null;
  return res.json();
}

export function apiRequest(path, options) {
  return request(path, options);
}

// Download a file through the backend and return the blob plus file name.
export async function apiDownload(path, fallbackName = 'download') {
  const res = await request(path, { responseType: 'blob' });
  const disposition = res.headers.get('content-disposition') || '';
  let fileName = fallbackName;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
  if (utf8Match) {
    try {
      fileName = decodeURIComponent(utf8Match[1]);
    } catch {
      // Keep the fallback name.
    }
  } else if (plainMatch) {
    fileName = plainMatch[1];
  }
  const blob = await res.blob();
  return { blob, fileName };
}

export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
