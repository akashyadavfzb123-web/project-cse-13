import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDate, timeLeft } from '../lib/format.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function statusOf(share, now) {
  if (share.revoked_at) return 'revoked';
  if (new Date(share.expires_at).getTime() <= now) return 'expired';
  return 'active';
}

const STATUS_BADGE = {
  active: { label: 'Active', variant: 'green' },
  expired: { label: 'Expired', variant: 'gray' },
  revoked: { label: 'Revoked', variant: 'red' },
};

export default function SharedFiles() {
  const { activeTenantId } = useTenant();
  const toast = useToast();
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/api/shares?tenant_id=${activeTenantId}`);
      setShares(data.shares || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep countdowns and status badges current while the page is open.
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  async function copyLink(share) {
    const url = `${window.location.origin}/s/${share.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied.');
    } catch {
      toast.error('Could not copy the link.');
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await apiRequest(`/api/shares/${revokeTarget.id}`, { method: 'DELETE' });
      toast.success('Share link revoked.');
      setRevokeTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not revoke the share link.');
    } finally {
      setRevoking(false);
    }
  }

  const now = Date.now();

  return (
    <>
      <PageHeader
        title="Shared files"
        description="Public share links for files in this organization."
        actions={
          <Button variant="secondary" onClick={load} loading={loading}>
            Refresh
          </Button>
        }
      />

      {loading && shares.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading share links</span>
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load share links"
          message={error.message}
          onRetry={load}
        />
      ) : shares.length === 0 ? (
        <EmptyState
          icon="🔗"
          title="No share links yet"
          description="Open the file details or file list and choose Share to create a link."
          action={
            <Link to="/app/files" className="link text-sm">
              Go to all files
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Link</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="hidden px-4 py-3 md:table-cell">Created by</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {shares.map((share) => {
                  const status = statusOf(share, now);
                  const badge = STATUS_BADGE[status];
                  return (
                    <tr key={share.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link
                          to={`/app/files/${share.file_id}`}
                          className="block max-w-[200px] truncate font-medium text-slate-900 hover:text-blue-700 hover:underline"
                          title={share.file_name}
                        >
                          {share.file_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <span
                            className="max-w-[140px] truncate font-mono text-xs text-slate-600 sm:max-w-[200px]"
                            title={share.token}
                          >
                            /s/{share.token.slice(0, 10)}…
                          </span>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => copyLink(share)}
                            disabled={status !== 'active'}
                          >
                            Copy
                          </Button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        <div>{formatDate(share.expires_at)}</div>
                        <div className="text-xs text-slate-500">
                          {status === 'active' ? `in ${timeLeft(share.expires_at)}` : status}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                        {share.created_by_name || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          {status === 'active' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50"
                              onClick={() => setRevokeTarget(share)}
                            >
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke share link"
        message={
          revokeTarget
            ? `Revoke the share link for ${revokeTarget.file_name}? The link stops working right away.`
            : ''
        }
        confirmLabel="Revoke link"
        loading={revoking}
        onConfirm={confirmRevoke}
        onClose={() => setRevokeTarget(null)}
      />
    </>
  );
}
