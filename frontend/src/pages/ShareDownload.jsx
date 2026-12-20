import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_BASE, saveBlob } from '../lib/api.js';
import Spinner from '../components/ui/Spinner.jsx';
import Button from '../components/ui/Button.jsx';
import { formatBytes } from '../lib/format.js';

function parseFileName(disposition, fallback) {
  if (!disposition) return fallback;
  const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const plain = disposition.match(/filename="?([^";]+)"?/i);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      // Use the fallback.
    }
  }
  return plain ? plain[1] : fallback;
}

function messageForStatus(status) {
  if (status === 410) return 'This share link has expired.';
  if (status === 403) return 'This share link was revoked and is no longer available.';
  if (404 === status) return 'This share link is not valid.';
  return 'Could not load this share link. Please try again.';
}

export default function ShareDownload() {
  const { token } = useParams();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });

    fetch(`${API_BASE}/s/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setState({ status: 'error', message: messageForStatus(res.status) });
          return;
        }
        const fileName = parseFileName(
          res.headers.get('content-disposition'),
          'shared-file',
        );
        const blob = await res.blob();
        if (active) setState({ status: 'ready', blob, fileName });
      })
      .catch(() => {
        if (active) {
          setState({
            status: 'error',
            message: 'Cannot reach the server. Check your connection and try again.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            CD
          </span>
          <span className="text-lg font-bold text-slate-900">CampusDrive</span>
        </Link>

        <div className="card p-6 text-center sm:p-8">
          {state.status === 'loading' && (
            <>
              <Spinner className="h-8 w-8 text-blue-600" />
              <p className="mt-4 text-sm text-slate-600">Checking the share link…</p>
            </>
          )}

          {state.status === 'error' && (
            <>
              <div className="text-3xl" aria-hidden="true">
                🔗
              </div>
              <h1 className="mt-3 text-lg font-bold text-slate-900">Share link unavailable</h1>
              <p role="alert" className="mt-1 text-sm text-slate-600">
                {state.message}
              </p>
            </>
          )}

          {state.status === 'ready' && (
            <>
              <div className="text-3xl" aria-hidden="true">
                📄
              </div>
              <h1 className="mt-3 text-lg font-bold text-slate-900">Shared file is ready</h1>
              <p className="mt-1 break-all text-sm font-medium text-slate-700">
                {state.fileName}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Size: {formatBytes(state.blob.size)}
              </p>
              <Button
                className="mt-5 w-full"
                onClick={() => saveBlob(state.blob, state.fileName)}
              >
                Download file
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
