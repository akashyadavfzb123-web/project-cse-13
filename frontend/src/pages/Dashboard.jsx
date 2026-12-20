import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import ProgressBar from '../components/ui/ProgressBar.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import UploadButton from '../components/files/UploadButton.jsx';
import FileTable from '../components/files/FileTable.jsx';
import { apiRequest } from '../lib/api.js';
import { formatBytes } from '../lib/format.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function StatCard({ label, value, hint }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export default function Dashboard() {
  const { activeTenantId, activeTenant, usage, refreshUsage, setUsage, usageLoading } = useTenant();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [membersCount, setMembersCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError('');
    try {
      const [filesRes, membersRes] = await Promise.all([
        apiRequest(`/api/files/recent?tenant_id=${activeTenantId}`),
        apiRequest(`/api/tenants/${activeTenantId}/members`).catch(() => null),
      ]);
      setFiles(filesRes.files || []);
      setMembersCount(membersRes?.members?.length ?? null);
    } catch (err) {
      setError(err.message || 'Could not load the dashboard.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    load();
  }, [load]);

  function handleDeleted(result) {
    setFiles((list) => list.filter((f) => f.id !== result.deleted_file_id));
    if (result.usage) setUsage(result.usage);
    else refreshUsage();
  }

  const percent = usage?.percentUsed ?? 0;

  return (
    <>
      <PageHeader
        title={`Welcome to ${activeTenant?.name || 'your organization'}`}
        description="Overview of storage, files and team members."
        actions={<UploadButton onUploaded={load} />}
      />

      {loading && files.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Storage used"
              value={usage ? formatBytes(usage.usedBytes) : '—'}
              hint={usage ? `of ${formatBytes(usage.limitBytes)}` : 'Loading…'}
            />
            <StatCard
              label="Remaining"
              value={usage ? formatBytes(usage.remainingBytes) : '—'}
              hint={usage ? `${usage.percentUsed}% used` : 'Loading…'}
            />
            <StatCard
              label="Files"
              value={usage ? usage.filesCount : '—'}
              hint={usage ? `${usage.versionsCount} stored versions` : 'Loading…'}
            />
            <StatCard
              label="Members"
              value={membersCount ?? '—'}
              hint={activeTenant?.role === 'owner' ? 'You are the owner' : 'You are a member'}
            />
          </div>

          <Card className="p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Storage usage</h2>
              <span className="text-xs text-slate-500">
                {usage
                  ? `${formatBytes(usage.usedBytes)} of ${formatBytes(usage.limitBytes)}`
                  : usageLoading
                    ? 'Loading…'
                    : '—'}
              </span>
            </div>
            <ProgressBar percent={percent} />
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
              <span>Used: {usage ? formatBytes(usage.usedBytes) : '—'}</span>
              <span>Remaining: {usage ? formatBytes(usage.remainingBytes) : '—'}</span>
              <Link to="/app/storage" className="link">
                View storage details
              </Link>
            </div>
          </Card>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent files</h2>
              <Link to="/app/files" className="link text-sm">
                View all files
              </Link>
            </div>
            {files.length === 0 ? (
              <EmptyState
                icon="📁"
                title="No files yet"
                description="Upload your first PDF, PNG, JPG or DOCX file to this organization."
                action={<UploadButton onUploaded={load} />}
              />
            ) : (
              <FileTable files={files} onDeleted={handleDeleted} />
            )}
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Quick actions</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/app/files" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Browse all files
              </Link>
              <Link to="/app/members" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                {activeTenant?.role === 'owner' ? 'Invite members' : 'View members'}
              </Link>
              <Link to="/app/storage" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Storage usage
              </Link>
              <Link to="/app/profile" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Profile settings
              </Link>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
