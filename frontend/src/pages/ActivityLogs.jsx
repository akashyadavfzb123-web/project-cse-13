import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import { apiRequest } from '../lib/api.js';
import { formatBytes, formatDate } from '../lib/format.js';
import { useTenant } from '../context/TenantContext.jsx';

const PAGE_SIZE = 50;

const ACTIONS = [
  { value: 'file.upload', label: 'Uploaded', variant: 'blue' },
  { value: 'file.download', label: 'Downloaded', variant: 'gray' },
  { value: 'file.share', label: 'Shared', variant: 'amber' },
  { value: 'file.restore', label: 'Restored', variant: 'green' },
  { value: 'file.delete', label: 'Deleted', variant: 'red' },
  { value: 'member.join', label: 'Joined', variant: 'blue' },
  { value: 'invite.create', label: 'Invite created', variant: 'gray' },
];

const ACTION_MAP = Object.fromEntries(ACTIONS.map((a) => [a.value, a]));

function describeLog(log) {
  const m = log.metadata || {};
  switch (log.action) {
    case 'file.upload': {
      const kind = m.is_new_version ? 'new version' : 'new file';
      const size = m.size_bytes != null ? ` · ${formatBytes(m.size_bytes)}` : '';
      return `v${m.version_no ?? '?'} (${kind})${size}`;
    }
    case 'file.download':
      return m.via === 'share_link' ? 'Through a public share link' : 'Current version';
    case 'file.share':
      return m.expires_at ? `Link expired at ${formatDate(m.expires_at)}` : 'Share link created';
    case 'file.restore':
      return `Restored v${m.version_no ?? '?'} as current`;
    case 'file.delete':
      return `${m.deleted_versions ?? 0} stored version(s) removed`;
    case 'member.join':
      return 'Joined with an invite code';
    case 'invite.create':
      return 'New invite code created';
    default:
      return '—';
  }
}

export default function ActivityLogs() {
  const { activeTenantId } = useTenant();
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (action) params.set('action', action);
      const data = await apiRequest(`/api/tenants/${activeTenantId}/activity?${params}`);
      setLogs(data.logs || []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, action, offset]);

  useEffect(() => {
    load();
  }, [load]);

  function changeAction(value) {
    setAction(value);
    setOffset(0);
  }

  const pageEnd = Math.min(offset + PAGE_SIZE, total);

  return (
    <>
      <PageHeader
        title="Activity logs"
        description="Uploads, downloads, shares, restores, deletes and member events in this organization."
        actions={
          <Button variant="secondary" onClick={load} loading={loading}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="activity-action" className="label">
            Action
          </label>
          <select
            id="activity-action"
            value={action}
            onChange={(e) => changeAction(e.target.value)}
            className="input w-56"
          >
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading activity logs</span>
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load activity logs"
          message={error.message}
          onRetry={load}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon="📋"
          title="No activity yet"
          description={
            action
              ? 'No events match this action filter.'
              : 'Upload, download, share or delete files to see events here.'
          }
        />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {logs.map((log) => {
                    const meta = ACTION_MAP[log.action] || {
                      label: log.action,
                      variant: 'gray',
                    };
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatDate(log.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                          {log.user_id ? log.user_name || 'Unknown user' : 'Public share link'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="max-w-[200px] truncate px-4 py-3 text-slate-700">
                          {log.file_name || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{describeLog(log)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
            <span>
              Showing {offset + 1}–{pageEnd} of {total}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
