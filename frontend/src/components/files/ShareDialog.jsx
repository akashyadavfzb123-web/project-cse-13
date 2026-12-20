import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import { apiRequest } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useConfig } from '../../lib/useConfig.js';
import { formatDate, timeLeft } from '../../lib/format.js';

export default function ShareDialog({ open, onClose, file }) {
  const toast = useToast();
  const config = useConfig();
  const [share, setShare] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);

  // Start fresh each time the dialog opens.
  useEffect(() => {
    if (open) {
      setShare(null);
      setError(null);
      setCreating(false);
      setTick(0);
    }
  }, [open, file?.id]);

  // Re-render every second so the countdown stays correct.
  useEffect(() => {
    if (!open || !share) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open, share]);

  async function createLink() {
    if (!file) return;
    setCreating(true);
    setError(null);
    try {
      const data = await apiRequest(`/api/files/${file.id}/share`, { method: 'POST' });
      setShare(data.share);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function copyLink(url) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied.');
    } catch {
      toast.error('Could not copy the link. Select it and copy manually.');
    }
  }

  if (!file) return null;

  const expiryMinutes = config?.shareLinkExpiryMinutes ?? 10;
  const shareUrl = share ? `${window.location.origin}/s/${share.token}` : '';
  const remaining = share ? timeLeft(share.expires_at) : '';
  const expired = share ? remaining === 'Expired' : false;
  void tick;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share file"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <p className="break-all text-sm font-medium text-slate-900">{file.name}</p>

      {!share && !error && (
        <>
          <p className="mt-2 text-sm text-slate-600">
            Create a public link to download the current version. The link expires
            after {expiryMinutes} minutes. Anyone with the link can download the
            file until then.
          </p>
          <Button className="mt-4" onClick={createLink} loading={creating}>
            Create share link
          </Button>
        </>
      )}

      {error && (
        <div className="mt-4">
          <ErrorState
            title="Could not create the share link"
            message={error.message}
            onRetry={createLink}
          />
        </div>
      )}

      {share && (
        <div className="mt-4">
          <label
            htmlFor="share-link-url"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Share link
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="share-link-url"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.target.select()}
              className="input min-w-0 flex-1 font-mono text-xs"
            />
            <Button
              variant="secondary"
              onClick={() => copyLink(shareUrl)}
              disabled={expired}
            >
              Copy
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {expired ? (
              <span className="font-medium text-red-600">Link expired</span>
            ) : (
              <span className="font-medium text-emerald-700">
                Expires in {remaining}
              </span>
            )}
            <span className="text-xs text-slate-500">
              Expires at {formatDate(share.expires_at)}
            </span>
          </div>
          {expired && (
            <p className="mt-2 text-xs text-slate-500">
              This link no longer works. Create a new link to share the file again.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
